import starlight from '@astrojs/starlight'
import { defineConfig } from 'astro/config'
import starlightLinksValidator from 'starlight-links-validator'

// Set inside the Docker container (see ../compose.yaml).
const inContainer = Boolean(process.env.VITE_USE_POLLING)
const REPO = 'https://github.com/vanam-san/fitvora'

// The site is a GitHub project page, so every internal link starts with /fitvora/.
export default defineConfig({
  site: 'https://vanam-san.github.io',
  base: '/fitvora',
  // Not Astro's default 4321, so it can run next to another Astro site.
  server: { host: inContainer, port: 4330 },
  vite: {
    server: {
      watch: { usePolling: inContainer },
    },
  },
  integrations: [
    starlight({
      title: 'Fitvora',
      description: 'An offline workout, nutrition and body tracker for Android, Windows and Linux.',
      logo: { src: './public/favicon.svg', alt: '' },
      favicon: '/favicon.svg',
      social: [{ icon: 'github', label: 'GitHub', href: REPO }],
      editLink: { baseUrl: `${REPO}/edit/master/website/` },
      customCss: ['./src/styles/custom.css'],
      components: { Head: './src/components/Head.astro' },
      // Fails the build when an internal link or heading does not exist.
      plugins: [starlightLinksValidator()],
      sidebar: [
        { label: 'Start here', items: ['start/features', 'start/install', 'start/first-start', 'start/computer'] },
        {
          label: 'Training',
          items: [
            'training/workouts',
            'training/exercises',
            'training/routines',
            'training/weekly-plan',
            'training/history',
          ],
        },
        { label: 'Food, body and steps', items: ['health/nutrition', 'health/body', 'health/steps'] },
        {
          label: 'Insights',
          items: ['insights/progress', 'insights/goals', 'insights/dashboards', 'insights/tools'],
        },
        { label: 'Settings', items: ['settings'] },
        { label: 'Your data', items: ['data/backup', 'data/export-import', 'data/csv', 'data/privacy'] },
        { label: 'Help', items: ['troubleshooting'] },
        {
          label: 'Development',
          collapsed: true,
          items: ['development/setup', 'development/architecture', 'development/website', 'development/releases'],
        },
      ],
    }),
  ],
})
