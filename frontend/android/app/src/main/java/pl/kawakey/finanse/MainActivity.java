package pl.kawakey.finanse;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import pl.kawakey.finanse.widgets.FinanslyWidgetsPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // własne wtyczki aplikacji trzeba zarejestrować przed super.onCreate (wtedy powstaje most Capacitora)
        registerPlugin(FinanslyWidgetsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
