package com.butcepro.app

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import androidx.annotation.RequiresApi

/**
 * Hizli Ayarlar (Quick Settings) dosemesi: kullanicinin bildirim panelinden tek
 * dokunusla Vardenk 15 sn Hizli Islem kokpitini acmasini saglar.
 */
@RequiresApi(Build.VERSION_CODES.N)
class VardenkQuickTileService : TileService() {

    companion object {
        private const val REQ_QUICK_TILE = 2001
    }

    override fun onStartListening() {
        super.onStartListening()
        qsTile?.apply {
            state = Tile.STATE_INACTIVE
            label = getString(R.string.quick_tile_label)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                subtitle = getString(R.string.app_name)
            }
            updateTile()
        }
    }

    override fun onClick() {
        super.onClick()
        if (isLocked) {
            unlockAndRun { launchQuick15Activity() }
        } else {
            launchQuick15Activity()
        }
    }

    private fun launchQuick15Activity() {
        val launchIntent = Intent(this, MainActivity::class.java).apply {
            action = "com.butcepro.app.ACTION_TILE_QUICK15"
            putExtra(MainActivity.EXTRA_OPEN_QUICK15, true)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val pending = PendingIntent.getActivity(
                this,
                REQ_QUICK_TILE,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            startActivityAndCollapse(pending)
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(launchIntent)
        }
    }
}
