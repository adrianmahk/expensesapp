import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// base './' so the build works at adrianmahk.github.io/expensesapp/ (project site).
export default defineConfig({ base: './', plugins: [react(), tailwindcss()] });
