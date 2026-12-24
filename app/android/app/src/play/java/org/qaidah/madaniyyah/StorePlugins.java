package org.qaidah.madaniyyah;

import com.getcapacitor.Plugin;
import java.util.Collections;
import java.util.List;

/** Google Play interdit aux applications de se mettre à jour elles-mêmes : il s'en charge. */
final class StorePlugins {

    static final List<Class<? extends Plugin>> LIST = Collections.emptyList();

    private StorePlugins() {}
}
