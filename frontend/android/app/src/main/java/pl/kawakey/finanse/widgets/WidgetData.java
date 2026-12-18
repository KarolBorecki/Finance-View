package pl.kawakey.finanse.widgets;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import androidx.annotation.Nullable;
import org.json.JSONException;
import org.json.JSONObject;

/** Migawka statystyk dla widgetów: zapis w SharedPreferences i odświeżanie dodanych widgetów. */
final class WidgetData {

    /** musi się zgadzać z SNAPSHOT_VERSION w src/homeWidgets.ts */
    static final int VERSION = 1;

    private static final String PREFS = "finansly_widgets";
    private static final String KEY = "snapshot";

    private WidgetData() {}

    static void save(Context context, String json) {
        prefs(context).edit().putString(KEY, json).apply();
    }

    /** null, gdy aplikacja jeszcze nic nie wysłała albo migawka ma inną wersję. */
    @Nullable
    static JSONObject load(Context context) {
        String raw = prefs(context).getString(KEY, null);
        if (raw == null) return null;
        try {
            JSONObject o = new JSONObject(raw);
            return o.optInt("v") == VERSION ? o : null;
        } catch (JSONException e) {
            return null;
        }
    }

    /** Przerysowuje wszystkie widgety Finansly, które są na ekranie głównym. */
    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        refresh(context, manager, SpendWidget.class, WidgetRender.KIND_SPEND);
        refresh(context, manager, BalanceWidget.class, WidgetRender.KIND_BALANCE);
        refresh(context, manager, AccountsWidget.class, WidgetRender.KIND_ACCOUNTS);
        refresh(context, manager, BudgetsWidget.class, WidgetRender.KIND_BUDGETS);
    }

    private static void refresh(Context context, AppWidgetManager manager, Class<?> provider, String kind) {
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, provider));
        for (int id : ids) {
            manager.updateAppWidget(id, WidgetRender.build(context, kind, manager, id));
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
