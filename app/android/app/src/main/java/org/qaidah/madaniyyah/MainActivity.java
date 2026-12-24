package org.qaidah.madaniyyah;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugins(StorePlugins.LIST);
        super.onCreate(savedInstanceState);
    }
}
