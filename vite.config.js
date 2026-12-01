import { defineConfig } from 'vite';

// GitHub Pages serves a project site under /<repo-name>/, not /. The deploy workflow sets BASE_PATH
// to that; locally (npm run dev) it stays '/'. Code must build URLs from import.meta.env.BASE_URL.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
});
