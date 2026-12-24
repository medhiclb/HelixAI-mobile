// Une requête par lancement, un évènement par ligne en JSON.
import Foundation

let a = CommandLine.arguments
let coeur = HelixReseauCoeur()
let debut = Date()
func dire(_ o: [String: Any]) {
  var o = o
  o["ms"] = Int(Date().timeIntervalSince(debut) * 1000)
  print(String(data: try! JSONSerialization.data(withJSONObject: o), encoding: .utf8)!)
}
let corps = a[5].isEmpty ? nil : a[5].data(using: .utf8)
let r = HelixRequete(
  url: URL(string: a[1])!, methode: corps == nil ? "GET" : "POST", entetes: ["X-Jeton": "secret"],
  corps: corps, epingle: a[2] == "-" ? nil : a[2], delai: Double(a[4])!)
coeur.requete("1", r) { e in
  switch e {
  case .reponse(let statut, let entetes): dire(["type": "reponse", "statut": statut, "entetes": entetes])
  case .morceau(let d): dire(["type": "morceau", "texte": String(data: d, encoding: .utf8) ?? ""])
  case .fin:
    dire(["type": "fin"])
    exit(0)
  case .erreur(let code):
    dire(["type": "erreur", "code": code])
    exit(0)
  }
}
if let s = Double(a[3]), s > 0 {
  DispatchQueue.main.asyncAfter(deadline: .now() + s) { coeur.annuler("1") }
}
DispatchQueue.main.asyncAfter(deadline: .now() + 20) { exit(3) }
dispatchMain()
