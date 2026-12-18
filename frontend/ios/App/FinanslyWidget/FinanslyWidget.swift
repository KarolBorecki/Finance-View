import SwiftUI
import UIKit
import WidgetKit

// Widgety Finansly na ekranie głównym i blokady (rozszerzenie WidgetKit, iOS 17+).
//
// Widgety niczego nie liczą: rysują ostatnią migawkę statystyk, którą aplikacja zapisała we wspólnych
// UserDefaults grupy aplikacji (src/homeWidgets.ts → wtyczka FinanslyWidgets → App/FinanslyWidgetsPlugin.swift).
// Wszystkie kwoty i opisy przychodzą gotowe, w języku aplikacji.

// MARK: - Migawka (kształt: WidgetSnapshot w src/homeWidgets.ts)

struct WidgetRow: Decodable {
    let label: String
    let value: String
    let color: String?
    let tone: String
    let progress: Double?
    let over: Bool
    let sub: String?
}

struct SpendSection: Decodable {
    let title: String
    let amount: String
    let caption: String
    let delta: String?
    let deltaTone: String?
    let perDay: String
}

/// bilans (footer), salda kont (total, empty), budżety i cele (empty)
struct ListSection: Decodable {
    let title: String
    let rows: [WidgetRow]
    let total: WidgetRow?
    let footer: String?
    let empty: String?
}

struct Snapshot: Decodable {
    let v: Int
    let generatedAt: Double
    let monthKey: String
    let monthLabel: String
    let updated: String
    let stale: String
    let openApp: String
    let spend: SpendSection
    let balance: ListSection
    let accounts: ListSection
    let budgets: ListSection

    /// nowy miesiąc, a aplikacja nie była od tego czasu otwierana
    var isStale: Bool {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM"
        return f.string(from: Date()) != monthKey
    }
}

enum SnapshotStore {
    /// musi się zgadzać z SNAPSHOT_VERSION w src/homeWidgets.ts
    static let version = 1

    static func load() -> Snapshot? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "FinanslyAppGroup") as? String,
              let defaults = UserDefaults(suiteName: group),
              let json = defaults.string(forKey: "snapshot"),
              let data = json.data(using: .utf8),
              let snap = try? JSONDecoder().decode(Snapshot.self, from: data),
              snap.v == version
        else { return nil }
        return snap
    }
}

// MARK: - Teksty spoza migawki (galeria widgetów, przed pierwszym uruchomieniem aplikacji)

enum L {
    private static let lang: String = {
        let code = Locale.preferredLanguages.first?.prefix(2) ?? "pl"
        return ["pl", "en", "uk"].contains(String(code)) ? String(code) : "en"
    }()

    private static func pick(_ pl: String, _ en: String, _ uk: String) -> String {
        switch lang {
        case "pl": return pl
        case "uk": return uk
        default: return en
        }
    }

    static var spendName: String { pick("Wydatki w tym miesiącu", "Spent this month", "Витрати цього місяця") }
    static var spendDesc: String { pick("Ile wydano od początku miesiąca i jak to wypada wobec poprzedniego.", "How much you have spent since the start of the month, compared with last month.", "Скільки витрачено з початку місяця порівняно з попереднім.") }
    static var balanceName: String { pick("Bilans miesiąca", "Month balance", "Баланс місяця") }
    static var balanceDesc: String { pick("Przychody, wydatki, oszczędności i to, co zostaje.", "Income, expenses, savings and what is left over.", "Доходи, витрати, заощадження й те, що залишається.") }
    static var accountsName: String { pick("Salda kont", "Account balances", "Залишки на рахунках") }
    static var accountsDesc: String { pick("Łączne saldo i salda poszczególnych kont.", "Total balance and the balance of each account.", "Загальний залишок і залишок кожного рахунку.") }
    static var budgetsName: String { pick("Budżety i cele", "Budgets and goals", "Бюджети й цілі") }
    static var budgetsDesc: String { pick("Wykorzystanie budżetów kategorii i postęp celów oszczędnościowych.", "Category budget usage and savings goal progress.", "Використання бюджетів категорій і прогрес цілей заощаджень.") }
    static var openApp: String { pick("Otwórz Finansly, aby wczytać dane", "Open Finansly to load your data", "Відкрийте Finansly, щоб завантажити дані") }
}

// MARK: - Kolory (jak motyw aplikacji, src/index.css)

extension Color {
    static func adaptive(light: UInt32, dark: UInt32) -> Color {
        Color(UIColor { traits in
            let v = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat((v >> 16) & 0xFF) / 255, green: CGFloat((v >> 8) & 0xFF) / 255, blue: CGFloat(v & 0xFF) / 255, alpha: 1)
        })
    }

    static let fIncome = adaptive(light: 0x059669, dark: 0x4ADE80)
    static let fExpense = adaptive(light: 0xE11D48, dark: 0xFB7185)
    static let fSaving = adaptive(light: 0x0284C7, dark: 0x7DD3FC)
    static let fAccent = adaptive(light: 0x0D9488, dark: 0x2DD4BF)
    static let fBackground = adaptive(light: 0xFFFFFF, dark: 0x14151C)

    static func tone(_ tone: String?) -> Color {
        switch tone {
        case "income": return .fIncome
        case "expense": return .fExpense
        case "saving": return .fSaving
        default: return .primary
        }
    }

    /// „#rrggbb” z migawki (kolor konta, kategorii, celu)
    init?(hex: String?) {
        guard let hex, hex.hasPrefix("#"), hex.count == 7, let v = UInt32(hex.dropFirst(), radix: 16) else { return nil }
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

// MARK: - Oś czasu

struct FinanslyEntry: TimelineEntry {
    let date: Date
    let snapshot: Snapshot?
}

struct FinanslyProvider: TimelineProvider {
    func placeholder(in context: Context) -> FinanslyEntry {
        FinanslyEntry(date: Date(), snapshot: nil)
    }

    func getSnapshot(in context: Context, completion: @escaping (FinanslyEntry) -> Void) {
        completion(FinanslyEntry(date: Date(), snapshot: SnapshotStore.load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<FinanslyEntry>) -> Void) {
        let entry = FinanslyEntry(date: Date(), snapshot: SnapshotStore.load())
        // nowe dane przychodzą z aplikacji (reloadAllTimelines); o północy widget sprawdza tylko, czy nie zaczął się nowy miesiąc
        let midnight = Calendar.current.startOfDay(for: Date().addingTimeInterval(24 * 3600))
        completion(Timeline(entries: [entry], policy: .after(midnight)))
    }
}

// MARK: - Wspólne elementy

struct UpdatedLine: View {
    let snap: Snapshot

    var body: some View {
        Text(snap.isStale ? snap.stale : snap.updated)
            .font(.system(size: 10))
            .foregroundStyle(snap.isStale ? Color.fExpense : Color.secondary)
            .lineLimit(1)
    }
}

struct EmptyState: View {
    let title: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.caption.bold()).foregroundStyle(.secondary).lineLimit(1)
            Spacer(minLength: 0)
            Text(L.openApp).font(.footnote).foregroundStyle(.secondary)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct RowView: View {
    let row: WidgetRow

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 6) {
                if let c = Color(hex: row.color) {
                    Circle().fill(c).frame(width: 7, height: 7)
                }
                Text(row.label).font(.caption).lineLimit(1)
                Spacer(minLength: 4)
                Text(row.value)
                    .font(.caption.bold())
                    .monospacedDigit()
                    .foregroundStyle(Color.tone(row.tone))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            if let p = row.progress {
                ProgressView(value: min(max(p, 0), 1))
                    .tint(row.over ? Color.fExpense : (Color(hex: row.color) ?? Color.fAccent))
            }
            if let sub = row.sub {
                Text(sub)
                    .font(.system(size: 10))
                    .foregroundStyle(row.over ? Color.fExpense : Color.secondary)
                    .lineLimit(1)
            }
        }
    }
}

// MARK: - Wydatki w tym miesiącu

struct SpendView: View {
    @Environment(\.widgetFamily) private var family
    let entry: FinanslyEntry

    var body: some View {
        if let snap = entry.snapshot {
            switch family {
            case .accessoryInline:
                Text("\(snap.spend.amount) · \(snap.monthLabel)")
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    Text(snap.spend.title).font(.caption2).lineLimit(1)
                    Text(snap.spend.amount).font(.headline).monospacedDigit().minimumScaleFactor(0.6).lineLimit(1)
                    if let delta = snap.spend.delta {
                        Text(delta).font(.caption2).lineLimit(1)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            default:
                VStack(alignment: .leading, spacing: 2) {
                    Text(snap.spend.title).font(.caption.bold()).foregroundStyle(.secondary).lineLimit(1)
                    Text(snap.spend.caption).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                    Spacer(minLength: 0)
                    Text(snap.spend.amount)
                        .font(.system(size: 28, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .minimumScaleFactor(0.5)
                        .lineLimit(1)
                    if let delta = snap.spend.delta {
                        Text(delta)
                            .font(.caption)
                            .foregroundStyle(snap.spend.deltaTone == "bad" ? Color.fExpense : snap.spend.deltaTone == "good" ? Color.fIncome : Color.secondary)
                            .lineLimit(family == .systemSmall ? 2 : 1)
                    }
                    Text(snap.spend.perDay).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                    Spacer(minLength: 0)
                    UpdatedLine(snap: snap)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        } else if family == .accessoryInline || family == .accessoryRectangular {
            Text(L.openApp)
        } else {
            EmptyState(title: L.spendName)
        }
    }
}

// MARK: - Widgety z listą (bilans, salda, budżety i cele)

enum ListKind {
    case balance, accounts, budgets

    var name: String {
        switch self {
        case .balance: return L.balanceName
        case .accounts: return L.accountsName
        case .budgets: return L.budgetsName
        }
    }

    func section(_ snap: Snapshot) -> ListSection {
        switch self {
        case .balance: return snap.balance
        case .accounts: return snap.accounts
        case .budgets: return snap.budgets
        }
    }
}

struct ListWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: FinanslyEntry
    let kind: ListKind

    /// ile wierszy mieści się w danym rozmiarze (wiersze z paskiem są wyższe)
    private func capacity(_ section: ListSection) -> Int {
        let tall = section.rows.contains { $0.progress != nil || $0.sub != nil }
        var n: Int
        switch family {
        case .systemLarge, .systemExtraLarge: n = tall ? 6 : 11
        default: n = tall ? 2 : 4
        }
        if section.total != nil { n -= 1 }
        return max(1, n)
    }

    var body: some View {
        if let snap = entry.snapshot {
            let section = kind.section(snap)
            let cap = capacity(section)
            let overflow = section.rows.count > cap
            let shown = Array(section.rows.prefix(overflow ? max(1, cap - 1) : cap))
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .firstTextBaseline) {
                    Text(section.title).font(.caption.bold()).lineLimit(1)
                    Spacer(minLength: 4)
                    if kind != .accounts && family != .systemSmall {
                        Text(snap.monthLabel).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                    }
                }
                if let total = section.total {
                    Text(total.value)
                        .font(.system(size: 22, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(Color.tone(total.tone))
                        .minimumScaleFactor(0.5)
                        .lineLimit(1)
                }
                if let empty = section.empty {
                    Spacer(minLength: 0)
                    Text(empty).font(.footnote).foregroundStyle(.secondary)
                } else {
                    ForEach(Array(shown.enumerated()), id: \.offset) { _, row in
                        RowView(row: row)
                    }
                    if overflow {
                        Text("+\(section.rows.count - shown.count)").font(.caption2).foregroundStyle(.secondary)
                    }
                }
                Spacer(minLength: 0)
                if let footer = section.footer, family != .systemSmall {
                    Text(footer).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                }
                UpdatedLine(snap: snap)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            EmptyState(title: kind.name)
        }
    }
}

// MARK: - Widgety

struct SpendWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FinanslySpend", provider: FinanslyProvider()) { entry in
            SpendView(entry: entry).containerBackground(Color.fBackground, for: .widget)
        }
        .configurationDisplayName(L.spendName)
        .description(L.spendDesc)
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
    }
}

struct BalanceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FinanslyBalance", provider: FinanslyProvider()) { entry in
            ListWidgetView(entry: entry, kind: .balance).containerBackground(Color.fBackground, for: .widget)
        }
        .configurationDisplayName(L.balanceName)
        .description(L.balanceDesc)
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct AccountsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FinanslyAccounts", provider: FinanslyProvider()) { entry in
            ListWidgetView(entry: entry, kind: .accounts).containerBackground(Color.fBackground, for: .widget)
        }
        .configurationDisplayName(L.accountsName)
        .description(L.accountsDesc)
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

struct BudgetsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FinanslyBudgets", provider: FinanslyProvider()) { entry in
            ListWidgetView(entry: entry, kind: .budgets).containerBackground(Color.fBackground, for: .widget)
        }
        .configurationDisplayName(L.budgetsName)
        .description(L.budgetsDesc)
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

@main
struct FinanslyWidgetBundle: WidgetBundle {
    var body: some Widget {
        SpendWidget()
        BalanceWidget()
        AccountsWidget()
        BudgetsWidget()
    }
}
