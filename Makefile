.PHONY: install dev build lint test smoke format formatting ci clean

install:
	npm ci

dev:
	npm run dev

build:
	npm run build

lint:
	npx eslint .

test:
	npm test

format:
	npm run formatting

formatting:
	npm run formatting

smoke:
	npm run smoke:build

ci: lint test formatting smoke

clean:
	rm -rf node_modules dist
