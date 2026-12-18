import UIKit
import Capacitor

/// Główny widok aplikacji (Main.storyboard): most Capacitora + własne wtyczki aplikacji,
/// które nie są paczkami npm i trzeba je zarejestrować ręcznie.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(FinanslyWidgetsPlugin())
    }
}
