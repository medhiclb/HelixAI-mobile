package com.pocketpal.helix

import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.pocketpal.specs.NativeHelixReseauSpec

/** Le module que voit JavaScript (`src/helix/reseau/transport.ts`). */
@ReactModule(name = NativeHelixReseauSpec.NAME)
class HelixReseauModule(contexte: ReactApplicationContext) : NativeHelixReseauSpec(contexte) {
  private val coeur = HelixReseauCoeur()

  override fun requete(id: String, options: ReadableMap) {
    val entetes = mutableMapOf<String, String>()
    options.getMap("entetes")?.entryIterator?.forEach { (nom, valeur) ->
      if (valeur is String) entetes[nom] = valeur
    }
    val r =
        HelixReseauCoeur.Requete(
            url = options.getString("url") ?: "",
            methode = options.getString("methode") ?: "GET",
            entetes = entetes,
            corps = texte(options, "corps")?.toByteArray(),
            epingle = texte(options, "epingle")?.lowercase(),
            delaiMs = if (options.hasKey("delaiMs")) options.getDouble("delaiMs").toLong() else 30_000,
        )
    coeur.requete(
        id,
        r,
        object : HelixReseauCoeur.Suivi {
          override fun reponse(statut: Int, entetes: Map<String, String>) =
              emettre(id, "reponse") {
                putInt("statut", statut)
                putMap("entetes", Arguments.createMap().apply { entetes.forEach { (n, v) -> putString(n, v) } })
              }

          override fun morceau(octets: ByteArray) =
              emettre(id, "morceau") {
                putString("donnees", Base64.encodeToString(octets, Base64.NO_WRAP))
              }

          override fun fin() = emettre(id, "fin") {}

          override fun erreur(code: String) = emettre(id, "erreur") { putString("code", code) }
        })
  }

  override fun annuler(id: String) = coeur.annuler(id)

  // Demandés par NativeEventEmitter ; il n'y a rien à compter ici.
  override fun addListener(eventName: String) {}

  override fun removeListeners(count: Double) {}

  override fun invalidate() {
    coeur.fermer()
    super.invalidate()
  }

  private fun texte(o: ReadableMap, cle: String): String? =
      if (o.hasKey(cle) && !o.isNull(cle)) o.getString(cle) else null

  private fun emettre(id: String, type: String, remplir: WritableMap.() -> Unit) {
    if (!reactApplicationContext.hasActiveReactInstance()) return
    val e = Arguments.createMap()
    e.putString("id", id)
    e.putString("type", type)
    e.remplir()
    reactApplicationContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("HelixReseau", e)
  }
}
