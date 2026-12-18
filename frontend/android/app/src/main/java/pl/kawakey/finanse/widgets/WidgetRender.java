package pl.kawakey.finanse.widgets;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import androidx.annotation.Nullable;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;
import pl.kawakey.finanse.R;

/**
 * Rysuje widgety z migawki przygotowanej przez aplikację (src/homeWidgets.ts). Wszystkie teksty
 * (kwoty, etykiety, opisy) przychodzą gotowe, w języku aplikacji — tutaj jest tylko układ i kolory.
 * Liczba wierszy zależy od wysokości widgetu: przy zmianie rozmiaru widget pokazuje więcej albo mniej.
 */
final class WidgetRender {

    static final String KIND_SPEND = "spend";
    static final String KIND_BALANCE = "balance";
    static final String KIND_ACCOUNTS = "accounts";
    static final String KIND_BUDGETS = "budgets";

    // przybliżone wysokości elementów (dp) do liczenia, ile wierszy się zmieści
    private static final int PADDING = 24;
    private static final int TITLE = 18;
    private static final int SMALL_LINE = 14;
    private static final int TOTAL = 30;
    private static final int ROW = 22;
    private static final int ROW_PROGRESS = 8;
    private static final int ROW_SUB = 13;

    private WidgetRender() {}

    static RemoteViews build(Context context, String kind, AppWidgetManager manager, int appWidgetId) {
        JSONObject snap = WidgetData.load(context);
        int height = heightDp(manager, appWidgetId);
        RemoteViews views = KIND_SPEND.equals(kind) ? spend(context, snap, height) : list(context, kind, snap, height);
        views.setOnClickPendingIntent(R.id.widget_root, openApp(context));
        return views;
    }

    // ---------------- wydatki w tym miesiącu ----------------

    private static RemoteViews spend(Context context, @Nullable JSONObject snap, int height) {
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_spend);
        if (snap == null) {
            v.setTextViewText(R.id.widget_title, context.getString(R.string.widget_spend_name));
            v.setTextViewText(R.id.spend_amount, "—");
            v.setTextViewText(R.id.spend_delta, context.getString(R.string.widget_open_app));
            v.setViewVisibility(R.id.widget_caption, View.GONE);
            v.setViewVisibility(R.id.spend_per_day, View.GONE);
            v.setViewVisibility(R.id.widget_updated, View.GONE);
            return v;
        }
        JSONObject s = obj(snap, "spend");
        v.setTextViewText(R.id.widget_title, text(s, "title"));
        v.setTextViewText(R.id.widget_caption, text(s, "caption"));
        v.setTextViewText(R.id.spend_amount, text(s, "amount"));
        String delta = str(s, "delta");
        if (delta != null) {
            v.setViewVisibility(R.id.spend_delta, View.VISIBLE);
            v.setTextViewText(R.id.spend_delta, delta);
            String tone = str(s, "deltaTone");
            textColor(context, v, R.id.spend_delta, "bad".equals(tone) ? R.color.widget_expense : "good".equals(tone) ? R.color.widget_income : R.color.widget_muted);
        } else {
            v.setViewVisibility(R.id.spend_delta, View.GONE);
        }
        v.setTextViewText(R.id.spend_per_day, text(s, "perDay"));
        // niski widget (1 rząd): sama kwota i porównanie
        boolean roomy = height >= 120;
        v.setViewVisibility(R.id.widget_caption, roomy ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.spend_per_day, roomy ? View.VISIBLE : View.GONE);
        updatedLine(context, v, snap, roomy);
        return v;
    }

    // ---------------- bilans, salda, budżety i cele ----------------

    private static RemoteViews list(Context context, String kind, @Nullable JSONObject snap, int height) {
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_list);
        v.removeAllViews(R.id.widget_rows);
        v.setViewVisibility(R.id.list_total, View.GONE);
        v.setViewVisibility(R.id.widget_footer, View.GONE);
        v.setViewVisibility(R.id.widget_more, View.GONE);

        if (snap == null) {
            v.setTextViewText(R.id.widget_title, context.getString(nameRes(kind)));
            v.setViewVisibility(R.id.widget_caption, View.GONE);
            v.setViewVisibility(R.id.widget_updated, View.GONE);
            showEmpty(v, context.getString(R.string.widget_open_app));
            return v;
        }

        JSONObject sec = obj(snap, kind);
        v.setTextViewText(R.id.widget_title, text(sec, "title"));
        int left = height - PADDING - TITLE - SMALL_LINE; // tytuł i „stan na …” są zawsze

        JSONObject total = sec.optJSONObject("total");
        if (total != null) {
            v.setViewVisibility(R.id.list_total, View.VISIBLE);
            v.setTextViewText(R.id.list_total, text(total, "value"));
            textColor(context, v, R.id.list_total, toneColor(str(total, "tone"), R.color.widget_text));
            left -= TOTAL;
        }

        String empty = str(sec, "empty");
        JSONArray rows = sec.optJSONArray("rows");
        int count = rows == null ? 0 : rows.length();
        if (empty != null || count == 0) {
            showEmpty(v, empty != null ? empty : "—");
        } else {
            v.setViewVisibility(R.id.widget_empty, View.GONE);
            int shown = 0;
            for (int i = 0; i < count; i++) {
                JSONObject r = rows.optJSONObject(i);
                if (r == null) continue;
                int h = rowHeight(r);
                boolean last = i == count - 1;
                // zostawiamy miejsce na „+N”, jeśli to nie ostatni wiersz
                if (h + (last ? 0 : SMALL_LINE) > left && shown > 0) break;
                v.addView(R.id.widget_rows, row(context, r));
                left -= h;
                shown++;
            }
            if (shown < count) {
                v.setViewVisibility(R.id.widget_more, View.VISIBLE);
                v.setTextViewText(R.id.widget_more, "+" + (count - shown));
                left -= SMALL_LINE;
            }
        }

        // miesiąc i stopka tylko wtedy, gdy zostało na nie miejsce
        boolean monthly = !KIND_ACCOUNTS.equals(kind);
        if (monthly && left >= SMALL_LINE) {
            v.setViewVisibility(R.id.widget_caption, View.VISIBLE);
            v.setTextViewText(R.id.widget_caption, text(snap, "monthLabel"));
            left -= SMALL_LINE;
        } else {
            v.setViewVisibility(R.id.widget_caption, View.GONE);
        }
        String footer = str(sec, "footer");
        if (footer != null && left >= SMALL_LINE) {
            v.setViewVisibility(R.id.widget_footer, View.VISIBLE);
            v.setTextViewText(R.id.widget_footer, footer);
        }
        updatedLine(context, v, snap, true);
        return v;
    }

    private static RemoteViews row(Context context, JSONObject r) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_row);
        row.setTextViewText(R.id.row_label, text(r, "label"));
        row.setTextViewText(R.id.row_value, text(r, "value"));
        textColor(context, row, R.id.row_value, toneColor(str(r, "tone"), R.color.widget_text));

        Integer color = parseColor(str(r, "color"));
        if (color != null) {
            row.setViewVisibility(R.id.row_dot, View.VISIBLE);
            row.setTextColor(R.id.row_dot, color);
        } else {
            row.setViewVisibility(R.id.row_dot, View.GONE);
        }

        boolean over = r.optBoolean("over", false);
        if (!r.isNull("progress")) {
            double p = Math.max(0, Math.min(1, r.optDouble("progress", 0)));
            row.setViewVisibility(R.id.row_progress, View.VISIBLE);
            row.setProgressBar(R.id.row_progress, 1000, (int) Math.round(p * 1000), false);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                int bar = over ? context.getColor(R.color.widget_expense) : color != null ? color : context.getColor(R.color.widget_accent);
                row.setColorStateList(R.id.row_progress, "setProgressTintList", ColorStateList.valueOf(bar));
            }
        } else {
            row.setViewVisibility(R.id.row_progress, View.GONE);
        }

        String sub = str(r, "sub");
        if (sub != null) {
            row.setViewVisibility(R.id.row_sub, View.VISIBLE);
            row.setTextViewText(R.id.row_sub, sub);
            textColor(context, row, R.id.row_sub, over ? R.color.widget_expense : R.color.widget_muted);
        } else {
            row.setViewVisibility(R.id.row_sub, View.GONE);
        }
        return row;
    }

    private static int rowHeight(JSONObject r) {
        return ROW + (r.isNull("progress") ? 0 : ROW_PROGRESS) + (str(r, "sub") == null ? 0 : ROW_SUB);
    }

    private static void showEmpty(RemoteViews v, String message) {
        v.setViewVisibility(R.id.widget_empty, View.VISIBLE);
        v.setTextViewText(R.id.widget_empty, message);
    }

    // ---------------- wspólne ----------------

    /** „stan na 18.12, 14:05” albo — w nowym miesiącu, przed otwarciem aplikacji — prośba o odświeżenie. */
    private static void updatedLine(Context context, RemoteViews v, JSONObject snap, boolean visible) {
        if (!visible) {
            v.setViewVisibility(R.id.widget_updated, View.GONE);
            return;
        }
        String month = new SimpleDateFormat("yyyy-MM", Locale.ROOT).format(new Date());
        boolean stale = !month.equals(str(snap, "monthKey"));
        v.setViewVisibility(R.id.widget_updated, View.VISIBLE);
        v.setTextViewText(R.id.widget_updated, text(snap, stale ? "stale" : "updated"));
        textColor(context, v, R.id.widget_updated, stale ? R.color.widget_expense : R.color.widget_muted);
    }

    private static int nameRes(String kind) {
        switch (kind) {
            case KIND_BALANCE:
                return R.string.widget_balance_name;
            case KIND_ACCOUNTS:
                return R.string.widget_accounts_name;
            case KIND_BUDGETS:
                return R.string.widget_budgets_name;
            default:
                return R.string.widget_spend_name;
        }
    }

    private static int toneColor(@Nullable String tone, int fallback) {
        if ("income".equals(tone)) return R.color.widget_income;
        if ("expense".equals(tone)) return R.color.widget_expense;
        if ("saving".equals(tone)) return R.color.widget_saving;
        return fallback;
    }

    /**
     * Kolor tekstu z zasobów. Od Androida 12 widget dostaje identyfikator zasobu, więc sam przełącza
     * się między jasnym i ciemnym motywem systemu; na starszych kolor jest wpisany na stałe.
     */
    private static void textColor(Context context, RemoteViews v, int viewId, int colorRes) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            v.setColor(viewId, "setTextColor", colorRes);
        } else {
            v.setTextColor(viewId, context.getColor(colorRes));
        }
    }

    private static int heightDp(AppWidgetManager manager, int appWidgetId) {
        Bundle options = manager.getAppWidgetOptions(appWidgetId);
        // w pionie wysokość widgetu to MAX_HEIGHT (MIN_HEIGHT dotyczy poziomu)
        int h = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        return h > 0 ? h : 160;
    }

    private static PendingIntent openApp(Context context) {
        Intent intent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (intent == null) intent = new Intent();
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Nullable
    private static Integer parseColor(@Nullable String hex) {
        if (hex == null) return null;
        try {
            return Color.parseColor(hex);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static JSONObject obj(JSONObject o, String key) {
        JSONObject r = o.optJSONObject(key);
        return r != null ? r : new JSONObject();
    }

    /** tekst albo null (brak klucza, null w JSON albo pusty napis) */
    @Nullable
    private static String str(@Nullable JSONObject o, String key) {
        if (o == null || o.isNull(key)) return null;
        String s = o.optString(key, "");
        return s.isEmpty() ? null : s;
    }

    private static String text(@Nullable JSONObject o, String key) {
        String s = str(o, key);
        return s != null ? s : "";
    }
}
