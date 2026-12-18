import Foundation
import Capacitor
import WidgetKit

/// Most między aplikacją (src/homeWidgets.ts) a widgetami na ekranie głównym i blokady.
/// Aplikacja wysyła gotową migawkę (JSON z tekstami do wyświetlenia), wtyczka zapisuje ją we wspólnych
/// UserDefaults grupy aplikacji (App Group — widzi je też rozszerzenie FinanslyWidget) i odświeża widgety.
/// Rejestracja: MainViewController.capacitorDidLoad().
@objc(FinanslyWidgetsPlugin)
public class FinanslyWidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FinanslyWidgetsPlugin"
    public let jsName = "FinanslyWidgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise)
    ]

    /// klucz i nazwa grupy muszą się zgadzać z FinanslyWidget/FinanslyWidget.swift (SnapshotStore)
    static let snapshotKey = "snapshot"

    @objc func update(_ call: CAPPluginCall) {
        guard let json = call.getString("json"), !json.isEmpty else {
            call.reject("Brak danych dla widgetów")
            return
        }
        // FinanslyAppGroup w Info.plist = $(APP_GROUP_ID) z ustawień projektu (domyślnie group.pl.kawakey.finanse)
        guard let group = Bundle.main.object(forInfoDictionaryKey: "FinanslyAppGroup") as? String, !group.isEmpty,
              let defaults = UserDefaults(suiteName: group) else {
            call.reject("Brak grupy aplikacji (App Group) dla widgetów")
            return
        }
        defaults.set(json, forKey: Self.snapshotKey)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}
