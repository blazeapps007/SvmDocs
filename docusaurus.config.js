// @ts-check
// Note: type annotations allow type checking and IDEs autocompletion

const lightCodeTheme = require('prism-react-renderer/themes/github');
const darkCodeTheme = require('prism-react-renderer/themes/vsDark');

function defineSection(section, options = {}) {
  return [
    '@docusaurus/plugin-content-docs',
    /** @type {import('@docusaurus/plugin-content-docs').Options} */
    ({
      path: `docs/${section}`,
      routeBasePath: section,
      id: section,
      sidebarPath: require.resolve('./sidebars.js'),
      breadcrumbs: true,
      editUrl: 'https://github.com/blazeapps007/SvmDocs/tree/main/',
      ...options,
    }),
  ];
}

const SECTIONS = [
  defineSection('develop'),
  defineSection('validate'),
  defineSection('protocol'),
];

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'SteemVM Docs',
  tagline: 'Build on the Steem Virtual Machine',
  // Deployment target is set by env: Vercel/local serve at the root; GitHub Pages sets BASE_URL=/SvmDocs/.
  url: process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://blazeapps007.github.io'),
  baseUrl: process.env.BASE_URL || '/',
  onBrokenLinks: 'warn',
  onBrokenMarkdownLinks: 'warn',
  favicon: 'img/steemvm.png',
  trailingSlash: false,

  // GitHub pages deployment config.
  // If you aren't using GitHub pages, you don't need these.
  organizationName: 'blazeapps007', // Usually your GitHub org/user name.
  projectName: 'SvmDocs', // Usually your repo name.

  // Even if you don't use internalization, you can use this field to set useful
  // metadata like html lang. For example, if your site is Chinese, you may want
  // to replace "en" with "zh-Hans".
  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  customFields: {
    project: {
      name: "SteemVM",
      denom: "STEEM",
      ticker: "STEEM",
      base_denom: "asteem",
      sbd_denom: "asbd",
      binary: "steemvmd",
      chain_id: "81630",
      chain_id_hex: "0x13ede",
      cosmos_chain_id: "SteemVM-Manaslu-81630",
      bech32_prefix: "steem",
      rpc_url: "https://evm.steemvmscan.com",
      cosmos_rpc_url: "https://rpc.steemvmscan.com",
      rest_url: "https://api.steemvmscan.com",
      rpc_url_local: "http://localhost:8545/",
      latest_version: "v0.0.9",
      mainnet_version: "v0.0.8",
      cosmos_evm_version: "v0.7.5",
      evm_explorer_url: "https://evmscan.steemvmscan.com",
      cosmos_explorer_url: "https://steemvmscan.com",
      app_url: "https://svmapp.com",
      github_url: "https://github.com/blazeapps007/SteemVirtualMachine-EVM",
      gateway_account: "svm.bank",
      docker_image: "steemblazer/steemvmd",
    },
  },

  presets: [
    [
      'classic',
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          path: 'docs/home',
          // routeBasePath: '/',
          sidebarPath: require.resolve('./sidebars.js'),
          breadcrumbs: true,
          // Please change this to your repo.
          // Remove this to remove the "edit this page" links.
          // editUrl:
          //   'https://github.com/facebook/docusaurus/tree/main/packages/create-docusaurus/templates/shared/',
        },
        blog: false,
        theme: {
          customCss: require.resolve('./src/css/custom.css'),
        },
      }),
    ],
  ],
  plugins: [
    ...SECTIONS,
    [
      '@docusaurus/plugin-ideal-image',
      {
        quality: 80,
        max: 1030, // max resized image's size.
        min: 640, // min resized image's size. if original is lower, use that size.
        steps: 2, // the max number of images generated between min and max (inclusive)
        disableInDev: false,
      },
    ],
    async function myPlugin(context, options) {
      return {
        name: "docusaurus-tailwindcss",
        configurePostCss(postcssOptions) {
          // Appends TailwindCSS and AutoPrefixer.
          postcssOptions.plugins.push(require("tailwindcss"));
          postcssOptions.plugins.push(require("autoprefixer"));
          return postcssOptions;
        },
      };
    },
  ],

  themeConfig:
    /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    ({
      navbar: {
        title: 'SteemVM Docs',
        logo: {
          href: '/',
          alt: 'SteemVM Logo',
          src: 'img/steemvm.svg',
        },
        items: [
          {
            position: 'left',
            label: 'Develop',
            to: '/develop',
          },
          {
            position: 'left',
            label: 'Validate',
            to: '/validate',
          },
          {
            position: 'left',
            label: 'Protocol',
            to: '/protocol',
          },
          {
            position: 'right',
            label: 'Tools',
            to: '/develop/tools',
          },
          {
            position: 'right',
            label: 'Networks',
            to: '/develop/api/networks',
          },
          {
            position: 'right',
            label: 'App',
            to: 'https://svmapp.com',
          },
          {
            href: 'https://github.com/blazeapps007/SteemVirtualMachine-EVM',
            className: 'pseudo-icon github-icon',
            position: 'right',
          },
        ],
      },
      footer: {
        style: 'dark',
        links: [
          {
            title: 'Docs',
            items: [
              {
                label: 'Build a Dapp',
                to: '/develop/smart-contracts',
              },
              {
                label: 'Run a Node',
                to: '/protocol/steemvmd-cli',
              },
              {
                label: 'Become a Validator',
                to: '/validate',
              },
            ],
          },
          {
            title: 'Network',
            items: [
              {
                label: 'SvmApp',
                href: 'https://svmapp.com',
              },
              {
                label: 'Explorer',
                href: 'https://steemvmscan.com',
              },
              {
                label: 'EVM Explorer',
                href: 'https://evmscan.steemvmscan.com',
              },
            ],
          },
          {
            title: 'More',
            items: [
              {
                label: 'svm.bank on Steem',
                href: 'https://steemitwallet.com/@svm.bank',
              },
              {
                label: 'SteemVM GitHub',
                href: 'https://github.com/blazeapps007/SteemVirtualMachine-EVM',
              },
            ],
          },
        ],
        copyright: `SteemVM documentation, adapted from the Evmos docs (LGPL-3.0). © ${new Date().getFullYear()} SteemVM contributors.`,
      },
      prism: {
        theme: lightCodeTheme,
        darkTheme: darkCodeTheme,
      },
      metadata: [
        {
          name: "SteemVM Docs",
          content: "Official SteemVM docs: the EVM-compatible Cosmos chain for the Steem blockchain's STEEM token."
        },
        {
          name: "author",
          content: "SteemVM contributors"
        },
        {
          name: "keywords",
          content: "SteemVM, Steem, STEEM, SBD, EVM, Cosmos SDK, cosmos/evm, bridge, MetaMask, smart contracts"
        },
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1.0"
        }
      ],
    }),
};

module.exports = config;
