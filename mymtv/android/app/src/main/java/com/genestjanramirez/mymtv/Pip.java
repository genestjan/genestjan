package com.genestjanramirez.mymtv;

import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.app.Activity;
import android.app.PendingIntent;
import android.app.PictureInPictureParams;
import android.app.RemoteAction;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Rect;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.util.Rational;
import android.view.View;

import java.util.Arrays;
import java.util.function.Consumer;

/**
 * Picture-in-picture: the video stays visible in a small window while the user does something
 * else. MainActivity only creates it on API 26+ with FEATURE_PICTURE_IN_PICTURE.
 */
@TargetApi(Build.VERSION_CODES.O)
final class Pip {
    private static final String ACTION = "com.genestjanramirez.mymtv.PIP";
    private static final String COMMAND = "command";

    private final Activity activity;
    private final BroadcastReceiver receiver;

    @SuppressLint("UnspecifiedRegisterReceiverFlag") // The flag only exists from API 33.
    Pip(Activity activity, Consumer<String> onCommand) {
        this.activity = activity;
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String command = intent.getStringExtra(COMMAND);
                if ("prev".equals(command) || "next".equals(command)
                        || "play".equals(command) || "pause".equals(command)) {
                    onCommand.accept(command);
                }
            }
        };
        IntentFilter filter = new IntentFilter(ACTION);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            activity.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            activity.registerReceiver(receiver, filter);
        }
    }

    void release() {
        activity.unregisterReceiver(receiver);
    }

    /** Keeps the window's buttons and (API 31+) automatic entry in step with the player. */
    void update(boolean playing, boolean autoEnter, View video) {
        try {
            activity.setPictureInPictureParams(params(playing, autoEnter, video));
        } catch (IllegalStateException e) {
            // Feature declared but refused by this device: behave as without PiP.
        }
    }

    /** Back at the top level, and leaving on API 26 to 30. False if the system refused. */
    boolean enter(boolean playing, View video) {
        try {
            return activity.enterPictureInPictureMode(params(playing, playing, video));
        } catch (IllegalStateException e) {
            return false; // onStop pauses as on a device without PiP.
        }
    }

    private PictureInPictureParams params(boolean playing, boolean autoEnter, View video) {
        PictureInPictureParams.Builder builder = new PictureInPictureParams.Builder()
                .setAspectRatio(new Rational(16, 9))
                .setActions(Arrays.asList(
                        action("prev", android.R.drawable.ic_media_previous, R.string.pip_previous, 1),
                        playing
                                ? action("pause", android.R.drawable.ic_media_pause, R.string.pip_pause, 2)
                                : action("play", android.R.drawable.ic_media_play, R.string.pip_play, 3),
                        action("next", android.R.drawable.ic_media_next, R.string.pip_next, 4)));
        // The 16:9 box in the middle of the page, where the full-screen picture sits.
        Rect area = new Rect();
        if (video != null && video.getGlobalVisibleRect(area) && !area.isEmpty()) {
            int width = Math.min(area.width(), area.height() * 16 / 9);
            int height = width * 9 / 16;
            int left = area.centerX() - width / 2;
            int top = area.centerY() - height / 2;
            builder.setSourceRectHint(new Rect(left, top, left + width, top + height));
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            builder.setAutoEnterEnabled(autoEnter);
            // The page lays itself out again in the small window, so do not stretch the old frame.
            builder.setSeamlessResizeEnabled(false);
        }
        return builder.build();
    }

    private RemoteAction action(String command, int icon, int title, int requestCode) {
        Intent intent = new Intent(ACTION)
                .setPackage(activity.getPackageName())
                .putExtra(COMMAND, command);
        PendingIntent pending = PendingIntent.getBroadcast(activity, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String label = activity.getString(title);
        return new RemoteAction(Icon.createWithResource(activity, icon), label, label, pending);
    }
}
