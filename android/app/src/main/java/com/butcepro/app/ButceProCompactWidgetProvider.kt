package com.butcepro.app

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.graphics.Color
import android.os.Bundle
import android.widget.RemoteViews

/**
 * 2x1 kompakt ana ekran widget'i: gunluk guvenli harcama payi ve tek dokunus
 * 15 sn hizli islem kisayolu sunar.
 */
class ButceProCompactWidgetProvider : AppWidgetProvider() {

    companion object {
        private const val REQ_COMPACT_MAIN = 1101
        private const val REQ_COMPACT_QUICK15 = 1102

        internal fun updateCompactWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            try {
                val summary = WidgetSummaryStore(context).load()
                val views = RemoteViews(context.packageName, R.layout.widget_butcepro_compact)
                val hasData = summary.updatedAt > 0L

                if (hasData) {
                    val safeDaily = if (summary.dailySafe.isFinite()) summary.dailySafe else 0.0
                    views.setTextViewText(
                        R.id.widgetCompactDailySafe,
                        ButceProWidgetProvider.formatMoney(safeDaily, summary.currency)
                    )
                    views.setTextColor(
                        R.id.widgetCompactDailySafe,
                        Color.parseColor(if (safeDaily < 0.0) "#FB7185" else "#34D399")
                    )
                } else {
                    views.setTextViewText(R.id.widgetCompactDailySafe, "--")
                    views.setTextColor(R.id.widgetCompactDailySafe, Color.parseColor("#10B981"))
                }

                views.setOnClickPendingIntent(
                    R.id.widgetCompactRoot,
                    ButceProWidgetProvider.createMainPendingIntent(context, REQ_COMPACT_MAIN)
                )
                views.setOnClickPendingIntent(
                    R.id.widgetCompactQuickBtn,
                    ButceProWidgetProvider.createQuick15PendingIntent(context, REQ_COMPACT_QUICK15)
                )

                appWidgetManager.updateAppWidget(appWidgetId, views)
            } catch (_: Throwable) {
            }
        }
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateCompactWidget(context, appWidgetManager, appWidgetId)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        updateCompactWidget(context, appWidgetManager, appWidgetId)
    }
}
