#!/usr/bin/env bash
set -e

# Start the Express server in the background
npm --prefix server run dev &
SERVER_PID=$!

# Stop the server automatically when you press Ctrl+C
cleanup() {
  kill "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# Start Expo in the foreground so you can scan the QR code and use shortcuts
cd app && npx expo start
