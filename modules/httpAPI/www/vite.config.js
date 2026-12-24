import {defineConfig} from 'vite'

export default defineConfig({
    base: '',
    build: {
        // The Content-Security-Policy does not allow data: URLs.
        assetsInlineLimit: 0,
        rollupOptions: {
            input: {
                main: 'index.html',
                user: 'user/index.html',
                analyze: 'analyze/index.html'
            }
        }
    }
})
