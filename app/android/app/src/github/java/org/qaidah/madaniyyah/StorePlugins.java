package org.qaidah.madaniyyah;

import com.getcapacitor.Plugin;
import java.util.Collections;
import java.util.List;

/** Plugins that only exist in the GitHub build. */
final class StorePlugins {

    static final List<Class<? extends Plugin>> LIST = Collections.singletonList(UpdaterPlugin.class);

    private StorePlugins() {}
}
