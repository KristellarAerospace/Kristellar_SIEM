# Log Collector Setup Guide

## Project Structure

This project contains:

- `backend` for the FastAPI backend
- `kristellar-soc` for the frontend

## Before You Start

Make sure the following are installed on the machine:

- Python 3.11 or a compatible Python version
- Node.js and `npm`
- MySQL Server
- PowerShell

## Extract the Project

1. Extract the zip file to a local folder.
2. Example location:

```powershell
C:\Users\<YourName>\Desktop\Log_collector
```

## Database Setup

1. Start MySQL Server.
2. Create a database named:

```text
log_management
```

3. Open `backend\.env` and verify these values match the MySQL setup on that machine:

- `MYSQL_USER`
- `MYSQL_PASSWORD`
- `MYSQL_HOST`
- `MYSQL_PORT`
- `MYSQL_DB`
- `HOST`
- `PORT`

Example backend env file:

```env
MYSQL_USER=root
MYSQL_PASSWORD=Java@123
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_DB=log_management
HOST=0.0.0.0
PORT=8000
```

## Backend Rules

- The backend should be run only in PowerShell.
- Do not use Command Prompt for backend activation or backend startup.
- Always run the backend from the project root folder.
- Do not run the backend from inside the `backend` folder.

Correct backend path:

```powershell
C:\path\to\Log_collector
```

Wrong backend path:

```powershell
C:\path\to\Log_collector\backend
```

## Backend Setup

1. Open PowerShell.
2. Move to the project root:

```powershell
cd C:\path\to\Log_collector
```

3. If `.venv` does not exist, create the virtual environment:

```powershell
python -m venv .venv
```

4. Activate the virtual environment:

```powershell
.\.venv\Scripts\Activate.ps1
```

5. If PowerShell blocks activation, run this first:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
```

6. Then activate again:

```powershell
.\.venv\Scripts\Activate.ps1
```

7. Install backend dependencies:

```powershell
pip install -r requirements.txt
```

## Start the Backend

Run this only from the project root in PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File .\start_backend.ps1
```

If the backend starts correctly, it will run on:

- `http://127.0.0.1:8000`
- `http://localhost:8000`

## Frontend Setup

1. Open a new terminal.
2. Move to the frontend folder:

```powershell
cd C:\path\to\Log_collector\kristellar-soc
```

3. Install frontend dependencies:

```powershell
npm install
```

## Start the Frontend

Run:

```powershell
npm run dev
```

If the frontend starts correctly, it will usually run on:

- `http://localhost:5173`

## Recommended Run Order

1. Start MySQL Server.
2. Open PowerShell.
3. Go to `Log_collector`.
4. Activate the virtual environment.
5. Run the backend from the project root.
6. Open a new terminal.
7. Go to `Log_collector\kristellar-soc`.
8. Run `npm install` if needed.
9. Run `npm run dev`.

## Quick Path Summary

- Backend run path: `Log_collector`
- Frontend run path: `Log_collector\kristellar-soc`

## Troubleshooting

### Backend database error

If the backend shows a MySQL login or database error:

- Make sure MySQL Server is running
- Make sure the `log_management` database exists
- Make sure `backend\.env` has the correct MySQL username and password

### Virtual environment activation issue

If the virtual environment does not activate:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\.venv\Scripts\Activate.ps1
```

### Frontend issue

If the frontend does not start:

1. Run:

```powershell
npm install
```

2. Then run:

```powershell
npm run dev
```

## Final Notes

- Backend must be run in PowerShell only.
- Backend must be started from the project root folder only.
- Frontend must be started from the `kristellar-soc` folder.
