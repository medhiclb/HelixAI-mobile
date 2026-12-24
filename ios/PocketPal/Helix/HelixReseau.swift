//
//  Le module que voit JavaScript (`src/helix/reseau/transport.ts`).
//

import Foundation
import React

@objc(HelixReseau)
final class HelixReseau: RCTEventEmitter {
  private static let evenement = "HelixReseau"
  private let coeur = HelixReseauCoeur()

  override static func requiresMainQueueSetup() -> Bool { false }
  override func supportedEvents() -> [String]! { [Self.evenement] }

  override func invalidate() {
    coeur.fermer()
    super.invalidate()
  }

  @objc(requete:options:)
  func requete(_ id: String, options: NSDictionary) {
    guard let adresse = options["url"] as? String, let url = URL(string: adresse),
      let methode = options["methode"] as? String
    else {
      emettre(id, ["type": "erreur", "code": "interne"])
      return
    }
    let epingle = options["epingle"] as? String
    let delai = (options["delaiMs"] as? NSNumber)?.doubleValue ?? 30_000
    let r = HelixRequete(
      url: url, methode: methode, entetes: options["entetes"] as? [String: String] ?? [:],
      corps: (options["corps"] as? String)?.data(using: .utf8), epingle: epingle?.lowercased(),
      delai: delai / 1000)
    coeur.requete(id, r) { [weak self] e in
      switch e {
      case .reponse(let statut, let entetes):
        self?.emettre(id, ["type": "reponse", "statut": statut, "entetes": entetes])
      case .morceau(let d):
        self?.emettre(id, ["type": "morceau", "donnees": d.base64EncodedString()])
      case .fin:
        self?.emettre(id, ["type": "fin"])
      case .erreur(let code):
        self?.emettre(id, ["type": "erreur", "code": code])
      }
    }
  }

  @objc(annuler:)
  func annuler(_ id: String) { coeur.annuler(id) }

  private func emettre(_ id: String, _ corps: [String: Any]) {
    sendEvent(withName: Self.evenement, body: corps.merging(["id": id]) { a, _ in a })
  }
}
