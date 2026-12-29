.PHONY: install dev lint test check e2e

install:
	npm ci

dev:
	npm run dev

lint:
	npm run lint && npm run format && npm run typecheck

test:
	npm test

check: lint test

e2e:
	@echo "Playwright arrives in W0-03" && exit 1
