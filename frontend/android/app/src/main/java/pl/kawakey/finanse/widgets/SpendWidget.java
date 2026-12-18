package pl.kawakey.finanse.widgets;

/** Wydatki od początku miesiąca i porównanie z poprzednim miesiącem. */
public class SpendWidget extends BaseWidget {
    @Override
    protected String kind() {
        return WidgetRender.KIND_SPEND;
    }
}
