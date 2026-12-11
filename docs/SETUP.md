# Cyber Hunter — Setup Guide

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | 18+ | Frontend build & runtime |
| npm | 9+ | Package management |
| Python | 3.11+ | Backend runtime |
| MongoDB Atlas connection string | Current | Database access |
| Git | Latest | Version control |

---

## Environment Configuration

Create a `.env` file in the project root with the following variables:

```env
# Application
ENVIRONMENT=development

# MongoDB
MONGODB_URL=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority&appName=CyberHunter
MONGODB_DB_NAME=cyber_hunter

# Authentication
SECRET_KEY=replace-me
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440

# Frontend
VITE_API_URL=http://localhost:8000

# AI (optional but recommended for AI features)
AI_PROVIDER=openrouter
OPENROUTER_API_KEY=your-openrouter-api-key
OPENROUTER_API_KEY_CYBERPAL=your-openrouter-cyberpal-api-key

# Debug mode (enables email display in admin, verbose logs)
DEBUG=true
```

---

## Local Development Setup

### 1. Clone the Repository

```bash
git clone https://github.com/GIL794/Cyber_Hunter-Paper.git
cd Cyber_Hunter-Paper
```

### 2. Configure Atlas Access

- Ensure your Atlas cluster allows your current IP address.
- Ensure the database user in the connection string has read/write access.
- Put the Atlas URI in the root `.env` file.

### 3. Backend Setup

```bash
# Create virtual environment (recommended)
python -m venv venv
source venv/bin/activate   # Linux/Mac
.\venv\Scripts\Activate    # Windows

# Install dependencies
pip install -r backend/requirements.txt

# Seed the database with the demo scenario
python -m backend.seed_single_scenario

# Start the dev server
uvicorn backend.app:app --reload --port 8000
```

The API will be available at `http://localhost:8000`. Check health at `http://localhost:8000/health`.

### 4. Frontend Setup

```bash
cd frontend-react

# Install dependencies
npm install

# Start development server
npm start
```

The app will open at `http://localhost:3000`.

---

## Running Tests

### Backend Tests

```bash
python -m pytest backend/tests/ -v --tb=short
```

With coverage:

```bash
python -m pytest backend/tests/ -v --cov=backend --cov-report=term
```

### Frontend Tests

```bash
cd frontend-react

# Run tests (single run)
npm test -- run

# With coverage
npm run test:coverage
```

---

## Troubleshooting

| Issue | Solution |
| ----- | -------- |
| MongoDB connection refused | Check Atlas IP access, credentials, and `MONGODB_URL` in the root `.env` |
| `ModuleNotFoundError` on backend | Run `pip install -r backend/requirements.txt` inside your venv |
| Frontend build fails | Delete `node_modules/` and run `npm install` again |
| JWT errors | Ensure `SECRET_KEY` is set in your environment |
| AI features unavailable | Set `OPENROUTER_API_KEY` or the app will fall back to non-AI/default behavior |
