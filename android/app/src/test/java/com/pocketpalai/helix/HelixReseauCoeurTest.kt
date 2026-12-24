package com.pocketpal.helix

import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import okhttp3.Protocol
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import okhttp3.tls.HandshakeCertificates
import okhttp3.tls.HeldCertificate
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class HelixReseauCoeurTest {
  /** Un nom qui n'est pas celui demandé : seule la clé doit compter. */
  private val certificat = HeldCertificate.Builder().commonName("Helix").addSubjectAlternativeName("autre.local").build()
  private val empreinte = empreinteDe(certificat.certificate)
  private val serveur = MockWebServer()
  private val coeur = HelixReseauCoeur()

  private class Recu : HelixReseauCoeur.Suivi {
    val fini = CountDownLatch(1)
    val premier = CountDownLatch(1)
    val finales = AtomicInteger()
    var statut = 0
    var texte = ""
    var instants = mutableListOf<Long>()
    var code: String? = null

    override fun reponse(statut: Int, entetes: Map<String, String>) {
      this.statut = statut
    }

    override fun morceau(octets: ByteArray) {
      texte += String(octets)
      instants += System.nanoTime() / 1_000_000
      premier.countDown()
    }

    override fun fin() = terminer(null)

    override fun erreur(code: String) = terminer(code)

    private fun terminer(c: String?) {
      code = c
      finales.incrementAndGet()
      fini.countDown()
    }

    fun attendre(): Recu {
      assertTrue("aucune fin", fini.await(10, TimeUnit.SECONDS))
      return this
    }
  }

  @Before
  fun ouvrir() {
    serveur.useHttps(
        HandshakeCertificates.Builder().heldCertificate(certificat).build().sslSocketFactory(), false)
    // Comme l'instance (Node, https) : un corps en morceaux n'existe pas en HTTP/2.
    serveur.protocols = listOf(Protocol.HTTP_1_1)
    serveur.start()
  }

  @After
  fun fermer() {
    coeur.fermer()
    serveur.shutdown()
  }

  private fun demander(
      epingle: String? = empreinte,
      corps: String? = null,
      delaiMs: Long = 3000,
      url: String = serveur.url("/essai").toString(),
  ): Recu =
      Recu().also {
        coeur.requete(
            "r",
            HelixReseauCoeur.Requete(
                url, if (corps == null) "GET" else "POST", mapOf("Authorization" to "Bearer secret"),
                corps?.toByteArray(), epingle, delaiMs),
            it)
      }

  @Test
  fun laBonneClePasse() {
    serveur.enqueue(MockResponse().setBody("bonjour"))
    val r = demander(corps = "é").attendre()
    assertEquals(null, r.code)
    assertEquals(200, r.statut)
    assertEquals("bonjour", r.texte)
    val q = serveur.takeRequest()
    assertEquals("Bearer secret", q.getHeader("Authorization"))
    assertEquals("é", q.body.readUtf8())
  }

  @Test
  fun uneAutreCleEstRefuseeAvantTouteRequete() {
    serveur.enqueue(MockResponse())
    assertEquals("epingle", demander(epingle = "0".repeat(64), corps = "secret").attendre().code)
    assertEquals(0, serveur.requestCount)
  }

  @Test
  fun uneConnexionOuverteNeSertPasAUneAutreEmpreinte() {
    serveur.enqueue(MockResponse().setBody("a"))
    serveur.enqueue(MockResponse().setBody("b"))
    demander().attendre()
    assertEquals("epingle", demander(epingle = "0".repeat(64)).attendre().code)
    assertEquals(1, serveur.requestCount)
  }

  @Test
  fun sansEmpreinteUnCertificatInconnuEstRefuse() {
    serveur.enqueue(MockResponse())
    assertEquals("epingle", demander(epingle = null).attendre().code)
    assertEquals(0, serveur.requestCount)
  }

  @Test
  fun laReponseArriveAuFilDeLEau() {
    serveur.enqueue(MockResponse().setChunkedBody("aaaaabbbbbccccc", 5).throttleBody(10, 300, TimeUnit.MILLISECONDS))
    val r = demander().attendre()
    assertEquals(null, r.code)
    assertEquals("aaaaabbbbbccccc", r.texte)
    assertTrue(r.instants.last() - r.instants.first() > 200)
  }

  @Test
  fun annulerCoupeEtNeLeDitQuUneFois() {
    serveur.enqueue(MockResponse().setBody("x".repeat(100)).throttleBody(1, 100, TimeUnit.MILLISECONDS))
    val r = demander()
    assertTrue(r.premier.await(5, TimeUnit.SECONDS))
    coeur.annuler("r")
    assertEquals("annule", r.attendre().code)
    assertEquals(1, r.finales.get())
  }

  @Test
  fun uneRedirectionNEstPasSuivie() {
    serveur.enqueue(MockResponse().setResponseCode(302).setHeader("Location", serveur.url("/ailleurs")))
    serveur.enqueue(MockResponse())
    assertEquals("redirection", demander().attendre().code)
    assertEquals(1, serveur.requestCount)
  }

  @Test
  fun leSilenceEtLaCoupureNeSontPasUneFin() {
    serveur.enqueue(MockResponse().setSocketPolicy(SocketPolicy.NO_RESPONSE))
    assertEquals("delai", demander(delaiMs = 400).attendre().code)
    serveur.enqueue(MockResponse().setBody("x".repeat(100_000)).setSocketPolicy(SocketPolicy.DISCONNECT_DURING_RESPONSE_BODY))
    assertEquals("coupe", demander().attendre().code)
  }

  @Test
  fun uneEcriturePartieNEstJamaisRejouee() {
    // `localhost` mène à deux adresses : il y a donc une autre route à tenter.
    repeat(2) { serveur.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST)) }
    assertEquals("coupe", demander(corps = "une seule fois").attendre().code)
    assertEquals(1, serveur.requestCount)
  }

  @Test
  fun personneAuBoutOuHttpEnClair() {
    val url = serveur.url("/").toString()
    serveur.shutdown()
    assertEquals("injoignable", demander(url = url).attendre().code)
    assertEquals("interne", demander(url = url.replace("https", "http")).attendre().code)
  }
}
