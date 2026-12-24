package com.pocketpal.helix

import java.io.IOException
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLPeerUnverifiedException
import javax.net.ssl.X509TrustManager
import okhttp3.Call
import okhttp3.Callback
import okhttp3.ConnectionPool
import okhttp3.ConnectionSpec
import okhttp3.Dispatcher
import okhttp3.EventListener
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.Response
import okio.BufferedSink

/** L'empreinte de la clé publique d'un certificat (SHA-256 du SubjectPublicKeyInfo). */
fun empreinteDe(certificat: X509Certificate): String =
    MessageDigest.getInstance("SHA-256").digest(certificat.publicKey.encoded).joinToString("") {
      "%02x".format(it)
    }

/**
 * La clé fait foi, et elle seule : ni le nom ni les dates du certificat, que
 * l'ordinateur refait quand son adresse change. Refuser ici arrête l'échange
 * de clés, avant le premier octet de la requête.
 */
internal class ConfianceEpinglee(private val attendue: String) : X509TrustManager {
  override fun checkServerTrusted(chaine: Array<out X509Certificate>?, type: String?) {
    val feuille = chaine?.firstOrNull() ?: throw CertificateException("sans certificat")
    if (empreinteDe(feuille) != attendue) throw CertificateException("autre clé")
  }

  override fun checkClientTrusted(chaine: Array<out X509Certificate>?, type: String?) {
    throw CertificateException("jamais serveur")
  }

  override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
}

/** Rien d'Android ni de React ici : cette classe s'essaie sur une simple JVM. */
class HelixReseauCoeur {
  class Requete(
      val url: String,
      val methode: String,
      val entetes: Map<String, String>,
      val corps: ByteArray?,
      /** Empreinte attendue, en hexadécimal minuscule. `null` : validation du système. */
      val epingle: String?,
      /** Silence le plus long accepté, en millisecondes. */
      val delaiMs: Long,
  )

  /** Un seul de [fin] ou [erreur] arrive, une fois. */
  interface Suivi {
    fun reponse(statut: Int, entetes: Map<String, String>)

    fun morceau(octets: ByteArray)

    fun fin()

    fun erreur(code: String)
  }

  /** Dit si la requête est partie : c'est ce qui sépare « injoignable » de « coupée ». */
  private class Depart {
    @Volatile var fait = false
  }

  /** Un corps envoyé une fois au plus : la connexion coupée, l'ordinateur a pu recevoir la demande. */
  private class UneFois(private val octets: ByteArray) : RequestBody() {
    override fun contentType(): MediaType? = null

    override fun contentLength() = octets.size.toLong()

    override fun isOneShot() = true

    override fun writeTo(sink: BufferedSink) {
      sink.write(octets)
    }
  }

  private object Temoin : EventListener() {
    override fun requestHeadersStart(call: Call) {
      call.request().tag(Depart::class.java)?.fait = true
    }
  }

  private val base =
      OkHttpClient.Builder()
          .followRedirects(false)
          .followSslRedirects(false)
          // Un nom peut mener à deux adresses (IPv6 et IPv4) : si la première refuse,
          // la suivante est essayée. À `false`, « injoignable » se disait à tort
          // (25/12/2026). Une écriture partie ne se rejoue pas pour autant : voir `UneFois`.
          .retryOnConnectionFailure(true)
          .connectionSpecs(listOf(ConnectionSpec.MODERN_TLS))
          .cache(null)
          // Plusieurs flux restent ouverts vers la même machine : réponse, code, approbations.
          .dispatcher(Dispatcher().apply { maxRequestsPerHost = 16 })
          .eventListener(Temoin)
          .build()

  // Un client par empreinte, chacun avec ses connexions : une connexion ouverte
  // pour une clé ne doit jamais resservir quand on en attend une autre.
  private val clients = ConcurrentHashMap<String, OkHttpClient>()
  private val appels = ConcurrentHashMap<String, Call>()

  fun requete(id: String, r: Requete, suivi: Suivi) {
    val adresse = r.url.toHttpUrlOrNull()
    if (adresse == null || !adresse.isHttps) {
      suivi.erreur("interne")
      return
    }
    val depart = Depart()
    val appel =
        try {
          val b = Request.Builder().url(adresse).tag(Depart::class.java, depart)
          r.entetes.forEach { (nom, valeur) -> b.header(nom, valeur) }
          b.method(r.methode, if (r.methode == "GET") null else UneFois(r.corps ?: ByteArray(0)))
          client(r.epingle)
              .newBuilder()
              .connectTimeout(r.delaiMs, TimeUnit.MILLISECONDS)
              .readTimeout(r.delaiMs, TimeUnit.MILLISECONDS)
              .writeTimeout(r.delaiMs, TimeUnit.MILLISECONDS)
              .build()
              .newCall(b.build())
        } catch (e: IllegalArgumentException) {
          suivi.erreur("interne")
          return
        }
    appels[id] = appel
    appel.enqueue(
        object : Callback {
          override fun onFailure(call: Call, e: IOException) {
            appels.remove(id)
            suivi.erreur(codeDe(e, call, depart.fait))
          }

          override fun onResponse(call: Call, response: Response) {
            val erreur =
                try {
                  response.use { lire(it, suivi) }
                } catch (e: IOException) {
                  codeDe(e, call, true)
                }
            appels.remove(id)
            if (erreur == null) suivi.fin() else suivi.erreur(erreur)
          }
        })
  }

  fun annuler(id: String) {
    appels[id]?.cancel()
  }

  fun fermer() {
    appels.values.forEach { it.cancel() }
    clients.clear()
  }

  private fun lire(r: Response, suivi: Suivi): String? {
    // Suivre emporterait le jeton vers une adresse que personne n'a choisie.
    if (r.isRedirect) return "redirection"
    suivi.reponse(r.code, r.headers.names().associateWith { r.headers.values(it).joinToString(", ") })
    val source = r.body?.source() ?: return null
    val tampon = ByteArray(16 * 1024)
    while (true) {
      // Rend ce qui est arrivé, sans attendre que le tampon soit plein.
      val n = source.read(tampon)
      if (n == -1) return null
      suivi.morceau(tampon.copyOf(n))
    }
  }

  private fun client(epingle: String?): OkHttpClient =
      clients.getOrPut(epingle ?: "") {
        if (epingle == null) {
          base.newBuilder().connectionPool(ConnectionPool()).build()
        } else {
          val confiance = ConfianceEpinglee(epingle)
          val ssl = SSLContext.getInstance("TLS")
          ssl.init(null, arrayOf(confiance), SecureRandom())
          base
              .newBuilder()
              .connectionPool(ConnectionPool())
              .sslSocketFactory(ssl.socketFactory, confiance)
              // Le nom ne compte pas, la clé vient d'être vérifiée ; on la revérifie
              // pourtant, au cas où une session TLS reprise aurait sauté l'étape.
              .hostnameVerifier { _, session ->
                val c = runCatching { session.peerCertificates.firstOrNull() }.getOrNull()
                c is X509Certificate && empreinteDe(c) == epingle
              }
              .build()
        }
      }

  private fun codeDe(e: IOException, appel: Call, partie: Boolean): String =
      when {
        appel.isCanceled() -> "annule"
        e is SSLPeerUnverifiedException || generateSequence<Throwable>(e) { it.cause }.any { it is CertificateException } -> "epingle"
        !partie -> "injoignable"
        e is java.net.SocketTimeoutException -> "delai"
        else -> "coupe"
      }
}
