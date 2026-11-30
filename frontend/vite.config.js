import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {fileURLToPath} from 'node:url';
export default defineConfig({plugins:[react(),tailwindcss()],base:'./',server:{fs:{allow:[fileURLToPath(new URL('../',import.meta.url))]}},build:{target:'es2022'}});
