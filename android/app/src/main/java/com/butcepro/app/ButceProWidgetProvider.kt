package com.butcepro.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.widget.RemoteViews

class ButceProWidgetProvider : AppWidgetProvider() {

    companion object {
        private const val ACTION_OPEN_MAIN = "com.butcepro.app.ACTION_OPEN_MAIN"
        private const val ACTION_OPEN_QUICK15 = "com.butcepro.app.ACTION_OPEN_QUICK15"
        private const val ACTION_REFRESH_WIDGET = "com.butcepro.app.ACTION_REFRESH_WIDGET"
        private const val REQ_OPEN_MAIN = 1001
        private const val REQ_OPEN_QUICK15 = 1002
        private const val REQ_REFRESH = 1003

        private const val COLOR_TEXT_MAIN = "#F8FAFC"
        private const val COLOR_EMERALD = "#10B981"
        private const val COLOR_EMERALD_BRIGHT = "#34D399"
        private const val COLOR_NEGATIVE = "#FB7185"

        fun requestUpdateAll(context: Context) {
            try {
                val appCtx = context.applicationContext
                val manager = AppWidgetManager.getInstance(appCtx)

                val fullIds = manager.getAppWidgetIds(ComponentName(appCtx, ButceProWidgetProvider::class.java))
                for (appWidgetId in fullIds) {
                    updateWidget(appCtx, manager, appWidgetId)
                }

                val compactIds = manager.getAppWidgetIds(ComponentName(appCtx, ButceProCompactWidgetProvider::class.java))
                for (appWidgetId in compactIds) {
                    ButceProCompactWidgetProvider.updateCompactWidget(appCtx, manager, appWidgetId)
                }
            } catch (_: Throwable) {
                // Ignore launcher/widget manager transient errors.
            }
        }

        internal fun formatMoney(value: Double, currency: String): String {
            return VardenkMoneyFormatter.formatWidgetMoney(value, currency)
        }

        internal fun createMainPendingIntent(context: Context, requestCode: Int = REQ_OPEN_MAIN): PendingIntent {
            val mainIntent = Intent(context, MainActivity::class.java).apply {
                action = ACTION_OPEN_MAIN
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            return PendingIntent.getActivity(
                context,
                requestCode,
                mainIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        internal fun createQuick15PendingIntent(context: Context, requestCode: Int = REQ_OPEN_QUICK15): PendingIntent {
            val quickIntent = Intent(context, MainActivity::class.java).apply {
                action = ACTION_OPEN_QUICK15
                putExtra(MainActivity.EXTRA_OPEN_QUICK15, true)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            return PendingIntent.getActivity(
                context,
                requestCode,
                quickIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        internal fun updateWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            try {
                val summary = WidgetSummaryStore(context).load()
                val views = RemoteViews(context.packageName, R.layout.widget_butcepro)

                val hasData = summary.updatedAt > 0L
                val monthLabel = when {
                    summary.month.isNotBlank() -> summary.month
                    hasData -> "Bu Ay"
                    else -> "Senkron Bekleniyor"
                }
                views.setTextViewText(R.id.widgetMonth, monthLabel)

                if (hasData) {
                    val safeNetWorth = if (summary.netWorth.isFinite()) summary.netWorth else 0.0
                    val safeRemaining = if (summary.remainingBudget.isFinite()) summary.remainingBudget else 0.0
                    val safeDaily = if (summary.dailySafe.isFinite()) summary.dailySafe else 0.0

                    views.setTextViewText(R.id.widgetNetWorth, formatMoney(safeNetWorth, summary.currency))
                    views.setTextViewText(R.id.widgetRemainingBudget, formatMoney(safeRemaining, summary.currency))
                    views.setTextViewText(R.id.widgetDailySafe, formatMoney(safeDaily, summary.currency))

                    views.setTextColor(
                        R.id.widgetNetWorth,
                        Color.parseColor(if (safeNetWorth < 0.0) COLOR_NEGATIVE else COLOR_TEXT_MAIN)
                    )
                    views.setTextColor(
                        R.id.widgetRemainingBudget,
                        Color.parseColor(if (safeRemaining < 0.0) COLOR_NEGATIVE else COLOR_EMERALD_BRIGHT)
                    )
                    views.setTextColor(
                        R.id.widgetDailySafe,
                        Color.parseColor(if (safeDaily < 0.0) COLOR_NEGATIVE else COLOR_EMERALD)
                    )
                } else {
                    views.setTextViewText(R.id.widgetNetWorth, "--")
                    views.setTextViewText(R.id.widgetRemainingBudget, "--")
                    views.setTextViewText(R.id.widgetDailySafe, "--")
                    views.setTextColor(R.id.widgetNetWorth, Color.parseColor(COLOR_TEXT_MAIN))
                    views.setTextColor(R.id.widgetRemainingBudget, Color.parseColor(COLOR_EMERALD_BRIGHT))
                    views.setTextColor(R.id.widgetDailySafe, Color.parseColor(COLOR_EMERALD))
                }

                views.setOnClickPendingIntent(R.id.widgetRoot, createMainPendingIntent(context))
                views.setOnClickPendingIntent(R.id.widgetQuickBtn, createQuick15PendingIntent(context))

                val refreshIntent = Intent(context, ButceProWidgetProvider::class.java).apply {
                    action = ACTION_REFRESH_WIDGET
                }
                val refreshPending = PendingIntent.getBroadcast(
                    context,
                    REQ_REFRESH,
                    refreshIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widgetRefreshBtn, refreshPending)

                appWidgetManager.updateAppWidget(appWidgetId, views)
            } catch (_: Throwable) {
                // Keep home screen launcher stable if widget update runs during background/boot transitions.
            }
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_REFRESH_WIDGET) {
            requestUpdateAll(context)
        }
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        updateWidget(context, appWidgetManager, appWidgetId)
    }
}
