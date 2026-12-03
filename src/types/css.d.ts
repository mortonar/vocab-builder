// Lets TypeScript accept side-effect CSS imports such as `import '@/global.css'`.
// Expo's generated expo-env.d.ts declares this too, but that file is gitignored
// and only exists after `expo start`, so clean CI checkouts need it here.
declare module '*.css';
