package org.qaidah.madaniyyah;

import java.io.BufferedReader;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Test server: serves one file, can resume, and can cut the connection midway. */
final class TinyServer implements Closeable {

    final List<String> ranges = Collections.synchronizedList(new ArrayList<>());
    /** bytes sent before cutting, for each request; after that everything is sent */
    volatile int[] cuts = {};
    volatile boolean canResume = true;

    private final ServerSocket socket = new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
    private final byte[] content;

    TinyServer(byte[] content) throws IOException {
        this.content = content;
        Thread thread = new Thread(this::serve);
        thread.setDaemon(true);
        thread.start();
    }

    String url(String path) {
        return "http://127.0.0.1:" + socket.getLocalPort() + path;
    }

    private void serve() {
        while (!socket.isClosed()) {
            try (Socket client = socket.accept()) {
                answer(client);
            } catch (IOException ignored) {
                // client gone or server closed
            }
        }
    }

    private void answer(Socket client) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(client.getInputStream()));
        String path = in.readLine().split(" ")[1];
        String range = null;
        for (String line; !(line = in.readLine()).isEmpty(); ) if (line.startsWith("Range: ")) range = line.substring(7);
        OutputStream out = client.getOutputStream();
        if (path.equals("/moved")) {
            out.write(("HTTP/1.1 302 Found\r\nLocation: " + url("/apk") + "\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").getBytes());
        } else if (path.equals("/text")) {
            out.write("HTTP/1.1 200 OK\r\nContent-Length: 19\r\nConnection: close\r\n\r\n{\"version\":\"1.0.1\"}".getBytes());
        } else if (path.equals("/apk")) {
            int request = ranges.size();
            ranges.add(range);
            boolean partial = range != null && canResume;
            String[] bounds = partial ? range.substring("bytes=".length()).split("-") : new String[] { "0" };
            int from = Integer.parseInt(bounds[0]);
            int length = (bounds.length > 1 ? Integer.parseInt(bounds[1]) + 1 : content.length) - from;
            out.write(("HTTP/1.1 " + (partial ? "206 Partial Content" : "200 OK") + "\r\nContent-Length: " + length + "\r\nConnection: close\r\n\r\n").getBytes());
            out.write(content, from, request < cuts.length ? Math.min(cuts[request], length) : length);
        } else {
            out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes());
        }
        out.flush();
    }

    @Override
    public void close() throws IOException {
        socket.close();
    }
}
