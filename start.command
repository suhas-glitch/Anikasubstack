#!/bin/bash
# The Rational Basis Review — One-Click Launcher
# Double-click this file in Finder to start the app

cd "$(dirname "$0")"

echo ""
echo "=================================================="
echo "  THE RATIONAL BASIS REVIEW"
echo "  Starting up..."
echo "=================================================="
echo ""

# Check for Python 3
if ! command -v python3 &> /dev/null; then
    echo "ERROR: Python 3 is not installed."
    echo "Please install it from https://www.python.org/downloads/"
    echo ""
    read -p "Press Enter to close..."
    exit 1
fi

# Install dependencies if needed
echo "Checking dependencies..."
python3 -c "import duckdb, fastapi, uvicorn, pyarrow" 2>/dev/null
if [ $? -ne 0 ]; then
    echo "Installing required packages (one-time setup)..."
    pip3 install duckdb fastapi uvicorn pyarrow wbgapi --break-system-packages 2>/dev/null || pip3 install duckdb fastapi uvicorn pyarrow wbgapi
    echo ""
fi

echo "Starting server..."
echo "Opening http://localhost:8000 in your browser..."
echo ""
echo "(Press Ctrl+C in this window to stop the server)"
echo ""

# Open browser after a short delay
(sleep 2 && open "http://localhost:8000") &

# Start the server
cd server
python3 app.py
