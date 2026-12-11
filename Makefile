.PHONY: help install test lint clean

help:
	@echo "Cyber-Hunter Platform - Available Commands:"
	@echo "  make install     - Install all dependencies"
	@echo "  make test        - Run test suite"
	@echo "  make lint        - Run code linting"
	@echo "  make clean       - Clean temporary files"
	@echo "  make init-db     - Initialize database"
	@echo "  make seed        - Seed demo data"

install:
	cd backend && pip install -r requirements.txt
	cd frontend-react && npm install

test:
	cd backend && pytest -v --cov=.
	cd frontend-react && npm test

lint:
	cd backend && flake8 .
	cd frontend-react && npm run lint

clean:
	find . -type d -name __pycache__ -exec rm -rf {} +
	find . -type f -name "*.pyc" -delete
	cd frontend-react && rm -rf build node_modules

init-db:
	python scripts/init_database.py

seed:
	python scripts/seed_data.py
