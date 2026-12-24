//
//  Le réseau vers l'ordinateur, sans rien de React : ce fichier se compile et
//  s'essaie seul sur un Mac (`scripts/helix/essai-swift.sh`).
//

import CryptoKit
import Foundation
import Security

/// L'empreinte de la clé publique d'un certificat (SHA-256 du SubjectPublicKeyInfo).
enum HelixEmpreinte {
  static func de(_ certificat: SecCertificate) -> String? {
    guard let spki = clePublique(dans: [UInt8](SecCertificateCopyData(certificat) as Data)) else {
      return nil
    }
    return SHA256.hash(data: spki).map { String(format: "%02x", $0) }.joined()
  }

  /// Le système ne rend que la clé nue, sans l'en-tête qui dit de quelle sorte
  /// elle est. On lit donc le certificat lui-même : cela vaut pour toute clé,
  /// sans table d'en-têtes à tenir à jour.
  static func clePublique(dans der: [UInt8]) -> [UInt8]? {
    guard let certificat = element(der, 0), certificat.balise == 0x30,
      let corps = element(der, certificat.contenu.lowerBound), corps.balise == 0x30
    else { return nil }
    var place = corps.contenu.lowerBound
    // La version (balise 0xA0) manque dans les certificats v1.
    if let version = element(der, place), version.balise == 0xA0 {
      place = version.contenu.upperBound
    }
    // Numéro de série, algorithme, émetteur, validité, sujet.
    for _ in 0..<5 {
      guard let e = element(der, place), e.contenu.upperBound <= corps.contenu.upperBound else {
        return nil
      }
      place = e.contenu.upperBound
    }
    guard let cle = element(der, place), cle.balise == 0x30,
      cle.contenu.upperBound <= corps.contenu.upperBound
    else { return nil }
    return Array(der[place..<cle.contenu.upperBound])
  }

  private static func element(_ d: [UInt8], _ debut: Int) -> (balise: UInt8, contenu: Range<Int>)? {
    guard debut >= 0, debut + 1 < d.count else { return nil }
    var place = debut + 2
    var longueur = Int(d[debut + 1])
    if longueur & 0x80 != 0 {
      let octets = longueur & 0x7F
      guard octets > 0, octets <= 4, place + octets <= d.count else { return nil }
      longueur = 0
      for i in 0..<octets { longueur = longueur << 8 | Int(d[place + i]) }
      place += octets
    }
    guard longueur <= d.count - place else { return nil }
    return (d[debut], place..<(place + longueur))
  }
}

struct HelixRequete {
  let url: URL
  let methode: String
  let entetes: [String: String]
  let corps: Data?
  /// Empreinte attendue, en hexadécimal minuscule. `nil` : validation du système.
  let epingle: String?
  let delai: TimeInterval
}

enum HelixEvenement {
  case reponse(statut: Int, entetes: [String: String])
  case morceau(Data)
  case fin
  case erreur(String)
}

final class HelixReseauCoeur: NSObject {
  typealias Suivi = (HelixEvenement) -> Void

  private final class EnCours {
    let suivi: Suivi
    let epingle: String?
    var reponse = false
    var motif: String?
    init(suivi: @escaping Suivi, epingle: String?) {
      self.suivi = suivi
      self.epingle = epingle
    }
  }

  // Toutes les délégations arrivent sur cette file, une à la fois : l'ordre des
  // morceaux est celui du réseau, et l'état n'a pas besoin de verrou.
  private let file: OperationQueue = {
    let q = OperationQueue()
    q.maxConcurrentOperationCount = 1
    return q
  }()
  // Une session par empreinte : une connexion ouverte pour une clé ne doit
  // jamais resservir quand on en attend une autre.
  private var sessions: [String: URLSession] = [:]
  private var enCours: [ObjectIdentifier: EnCours] = [:]
  private var taches: [String: URLSessionDataTask] = [:]

  func requete(_ id: String, _ r: HelixRequete, suivi: @escaping Suivi) {
    file.addOperation { [self] in
      guard r.url.scheme?.lowercased() == "https", r.url.host != nil else {
        suivi(.erreur("interne"))
        return
      }
      var u = URLRequest(url: r.url, cachePolicy: .reloadIgnoringLocalAndRemoteCacheData)
      u.httpMethod = r.methode
      u.httpBody = r.corps
      u.httpShouldHandleCookies = false
      // Chez Apple, ce délai mesure le silence : il repart à chaque octet reçu.
      u.timeoutInterval = r.delai
      for (nom, valeur) in r.entetes { u.setValue(valeur, forHTTPHeaderField: nom) }
      let tache = session(r.epingle).dataTask(with: u)
      enCours[ObjectIdentifier(tache)] = EnCours(
        suivi: { [weak self] e in
          switch e {
          case .fin, .erreur: self?.taches[id] = nil
          default: break
          }
          suivi(e)
        }, epingle: r.epingle)
      taches[id] = tache
      tache.resume()
    }
  }

  func annuler(_ id: String) {
    file.addOperation { [self] in
      guard let tache = taches[id] else { return }
      enCours[ObjectIdentifier(tache)]?.motif = "annule"
      tache.cancel()
    }
  }

  func fermer() {
    file.addOperation { [self] in
      sessions.values.forEach { $0.invalidateAndCancel() }
      sessions = [:]
    }
  }

  private func session(_ epingle: String?) -> URLSession {
    let cle = epingle ?? ""
    if let s = sessions[cle] { return s }
    let c = URLSessionConfiguration.ephemeral
    c.urlCache = nil
    c.httpCookieStorage = nil
    c.httpShouldSetCookies = false
    c.urlCredentialStorage = nil
    c.waitsForConnectivity = false
    c.tlsMinimumSupportedProtocolVersion = .TLSv12
    // Un flux reste ouvert le temps d'une réponse longue ou d'une session de code.
    c.timeoutIntervalForResource = 24 * 3600
    c.httpMaximumConnectionsPerHost = 8
    let s = URLSession(configuration: c, delegate: self, delegateQueue: file)
    sessions[cle] = s
    return s
  }

  private static func code(_ e: Error, reponse: Bool) -> String {
    guard let u = e as? URLError else { return "interne" }
    switch u.code {
    case .cannotFindHost, .cannotConnectToHost, .dnsLookupFailed, .notConnectedToInternet,
      .internationalRoamingOff, .dataNotAllowed, .secureConnectionFailed,
      .appTransportSecurityRequiresSecureConnection:
      return "injoignable"
    case .serverCertificateUntrusted, .serverCertificateHasBadDate,
      .serverCertificateHasUnknownRoot, .serverCertificateNotYetValid, .clientCertificateRequired,
      .clientCertificateRejected:
      return "epingle"
    case .timedOut:
      return "delai"
    case .cancelled:
      return "annule"
    case .networkConnectionLost, .cannotParseResponse, .badServerResponse, .zeroByteResource:
      return "coupe"
    default:
      return reponse ? "coupe" : "interne"
    }
  }
}

extension HelixReseauCoeur: URLSessionDataDelegate {
  // Au niveau de la tâche, et non de la session : c'est là qu'on sait quelle
  // requête attend. L'échange de clés n'est pas fini, aucun octet de la requête
  // n'est parti : refuser ici, c'est ne rien avoir dit à l'autre machine.
  func urlSession(
    _ session: URLSession, task: URLSessionTask, didReceive defi: URLAuthenticationChallenge,
    completionHandler finir: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    let e = enCours[ObjectIdentifier(task)]
    guard defi.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
      let confiance = defi.protectionSpace.serverTrust, let e
    else {
      // Un mot de passe HTTP, un certificat client : nous n'en donnons jamais.
      e?.motif = "epingle"
      finir(.cancelAuthenticationChallenge, nil)
      return
    }
    guard let attendue = e.epingle else {
      finir(.performDefaultHandling, nil)
      return
    }
    let chaine = SecTrustCopyCertificateChain(confiance) as? [SecCertificate]
    if let feuille = chaine?.first, let vue = HelixEmpreinte.de(feuille), vue == attendue {
      finir(.useCredential, URLCredential(trust: confiance))
    } else {
      e.motif = "epingle"
      finir(.cancelAuthenticationChallenge, nil)
    }
  }

  func urlSession(
    _ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest, completionHandler finir: @escaping (URLRequest?) -> Void
  ) {
    // Suivre emporterait le jeton vers une adresse que personne n'a choisie.
    enCours[ObjectIdentifier(task)]?.motif = "redirection"
    finir(nil)
    task.cancel()
  }

  func urlSession(
    _ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
    completionHandler finir: @escaping (URLSession.ResponseDisposition) -> Void
  ) {
    guard let e = enCours[ObjectIdentifier(dataTask)], e.motif == nil,
      let http = response as? HTTPURLResponse
    else {
      finir(.cancel)
      return
    }
    e.reponse = true
    var entetes: [String: String] = [:]
    for (nom, valeur) in http.allHeaderFields { entetes["\(nom)"] = "\(valeur)" }
    e.suivi(.reponse(statut: http.statusCode, entetes: entetes))
    finir(.allow)
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    guard let e = enCours[ObjectIdentifier(dataTask)], e.motif == nil else { return }
    e.suivi(.morceau(data))
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError erreur: Error?) {
    guard let e = enCours.removeValue(forKey: ObjectIdentifier(task)) else { return }
    if let motif = e.motif {
      e.suivi(.erreur(motif))
    } else if let erreur {
      e.suivi(.erreur(Self.code(erreur, reponse: e.reponse)))
    } else {
      e.suivi(.fin)
    }
  }
}
