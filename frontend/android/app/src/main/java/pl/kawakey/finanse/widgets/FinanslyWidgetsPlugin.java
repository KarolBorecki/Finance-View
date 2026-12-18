package pl.kawakey.finanse.widgets;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Most między aplikacją (src/homeWidgets.ts) a widgetami na ekranie głównym.
 * Aplikacja wysyła gotową migawkę (JSON z tekstami do wyświetlenia), a wtyczka zapisuje ją
 * i od razu przerysowuje wszystkie dodane widgety Finansly.
 */
@CapacitorPlugin(name = "FinanslyWidgets")
public class FinanslyWidgetsPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        String json = call.getString("json");
        if (json == null || json.isEmpty()) {
            call.reject("Brak danych dla widgetów");
            return;
        }
        Context context = getContext();
        WidgetData.save(context, json);
        WidgetData.refreshAll(context);
        call.resolve();
    }
}
