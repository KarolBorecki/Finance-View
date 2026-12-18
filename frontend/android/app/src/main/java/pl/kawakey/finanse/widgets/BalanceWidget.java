package pl.kawakey.finanse.widgets;

/** Bilans miesiąca: przychody, wydatki, oszczędności i co zostaje. */
public class BalanceWidget extends BaseWidget {
    @Override
    protected String kind() {
        return WidgetRender.KIND_BALANCE;
    }
}
