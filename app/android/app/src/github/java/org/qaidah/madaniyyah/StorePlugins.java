package org.qaidah.madaniyyah;

import com.getcapacitor.Plugin;
import java.util.Collections;
import java.util.List;

/** Modules propres à la version distribuée sur GitHub. */
final class StorePlugins {

    static final List<Class<? extends Plugin>> LIST = Collections.singletonList(UpdaterPlugin.class);

    private StorePlugins() {}
}
