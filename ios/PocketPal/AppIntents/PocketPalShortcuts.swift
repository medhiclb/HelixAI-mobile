//
//  PocketPalShortcuts.swift
//  PocketPal
//
//  App Shortcuts provider for PocketPal
//

import Foundation
import AppIntents

@available(iOS 16.0, *)
struct PocketPalShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AskPalIntent(),
            phrases: [
                "Demander à \(.applicationName)",
                "Question pour \(.applicationName)",
                "Ask \(.applicationName)",
            ],
            shortTitle: "Demander à un persona",
            systemImageName: "message.fill"
        )
        
        AppShortcut(
            intent: OpenPalChatIntent(),
            phrases: [
                "Ouvrir un Chat dans \(.applicationName)",
                "Open a \(.applicationName) chat",
            ],
            shortTitle: "Ouvrir un Chat",
            systemImageName: "bubble.left.and.bubble.right.fill"
        )
    }
}

