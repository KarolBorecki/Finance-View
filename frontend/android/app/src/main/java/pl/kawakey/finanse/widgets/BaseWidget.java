package pl.kawakey.finanse.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

/**
 * Wspólna część widgetów Finansly. Widgety same niczego nie liczą — rysują ostatnią migawkę
 * zapisaną przez aplikację (WidgetData), więc system nie musi ich budzić okresowo (updatePeriodMillis = 0).
 */
public abstract class BaseWidget extends AppWidgetProvider {

    /** rodzaj widgetu: WidgetRender.KIND_* */
    protected abstract String kind();

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            manager.updateAppWidget(id, WidgetRender.build(context, kind(), manager, id));
        }
    }

    /** zmiana rozmiaru: więcej miejsca = więcej wierszy */
    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int appWidgetId, Bundle newOptions) {
        manager.updateAppWidget(appWidgetId, WidgetRender.build(context, kind(), manager, appWidgetId));
    }
}
