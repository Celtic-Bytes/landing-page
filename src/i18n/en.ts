import type { Translations } from "./types";

export const en: Translations = {
  meta: {
    title: "celticbytes — Free apps and open-source tools",
    description:
      "Explore free desktop apps such as Meovies and Ducktor, plus open-source Opencode plugins.",
    pageDescriptions: {
      about:
        "Stephane, the programmer behind celticbytes, creates free and open-source software and shares it with the world.",
      contact:
        "Get in touch with Stephane, the creator of celticbytes: send a message with the contact form or reach him through his public LinkedIn profile.",
      faq: "Answers about celticbytes: privacy and data collection, why some apps include ads, and where Meovies stores your data.",
      meovies:
        "Meovies organizes your movie and series library on your own machine. Free desktop software, currently in development.",
      ducktor:
        "Ducktor is a free, open-source app that translates text and checks spelling with local AI. It works offline after you download a model.",
      openaiUse:
        "OpenAI Use is a free, open-source Opencode plugin with a 30-day usage summary and optional ChatGPT quota tracking.",
      systemResources:
        "System Resources is a free, open-source Opencode plugin showing live CPU, RAM, swap and GPU readings in the terminal.",
      cbSkills:
        "Free, open-source Agent Skills for software development, plus two coordinated Opencode V2 agents that split planning from implementation.",
      support:
        "Support celticbytes with a voluntary contribution: help develop and maintain free apps and tools. Contributions unlock no features or perks.",
    },
  },
  nav: {
    home: "celticbytes home",
    main: "Main navigation",
    language: "Language",
    software: "Software",
    meovies: "Meovies",
    ducktor: "Ducktor",
    support: "Support celticbytes",
  },
  skip: {
    target: "Skip to main content",
  },
  hero: {
    title: "Free software for the world.",
    lead: "We design and develop free applications with every feature unlocked so the world can enjoy them.",
  },
  products: {
    adsTitle: "Free with ads",
    ossTitle: "Free, open source & ad-free",
    free: "Free",
    withAds: "With ads",
    openSource: "Open source",
    forDevelopers: "For developers",
    inDevelopment: "In development",
    seeDetails: "See details",
    noScreenshot: "Screenshot coming soon",
    dotsAria: "Show a product",
    pauseLabel: "Pause automatic scrolling",
    meovies: {
      tagline:
        "Organize your movie and series library — it all stays on your machine.",
    },
    ducktor: {
      tagline:
        "Offline translator and spell checker powered by local AI. Your words never leave your computer.",
    },
    openaiUse: {
      tagline:
        "Opencode plugin that shows the real-time usage of your OpenAI (ChatGPT) subscription.",
    },
    systemResources: {
      tagline:
        "Opencode plugin that shows live CPU, RAM, swap and GPU readings in the terminal.",
    },
    cbSkills: {
      tagline:
        "Celticbytes skills is a package of artificial intelligence skills and agents for software development.",
    },
  },
  meovies: {
    title: "Meovies",
    description: {
      lead: "Meovies is ",
      free: "free",
      mid: " desktop software for Windows, Linux and Mac that manages your movie and series library. It searches the internet for the metadata of your titles and then reorganizes your library. ",
      noTelemetry: "There is no telemetry",
      tail: ": your library and its data stay on your own machine.",
    },
    warning: "In development — Meovies is not ready for public use yet.",
    status:
      "Meovies is still under construction. When it is ready, builds for Windows, Linux and macOS will be available below.",
    downloadTitle: "Download",
    unavailable: "Not available yet",
    unavailableText:
      "Meovies is still in development. Download links for Windows, Linux and macOS will appear here once the first release is out.",
    features: [
      {
        title: "Your library, organized",
        text: "Meovies scans the movies and series on your computer and renames and reorganizes your files into a consistent structure.",
      },
      {
        title: "Metadata from the internet",
        text: "It searches online providers for posters, descriptions and details of your titles, so every entry in your library is complete.",
      },
      {
        title: "Movies and series",
        text: "Manage both in a single library, down to the season and episode level.",
      },
      {
        title: "Local and private",
        text: "Your library and its data live on your own machine. The internet is only used to look up metadata and images for your titles.",
      },
    ],
  },
  ducktor: {
    title: "Ducktor",
    description: {
      intro:
        "Ducktor is a cross-platform desktop application for translating between languages and checking spelling.",
      freeLead: "This application is ",
      free: "free",
      joinerFree: " and ",
      openSource: "open source",
      mid: ". When you first install Ducktor, you'll need to download one or more AI models of your choice. After that, it will work completely ",
      offline: "offline",
      tail: " (no internet needed).",
      featuresLead: "It also offers other features, such as:",
      examples: [
        "You can dictate text and Ducktor will transcribe it automatically.",
        "You can listen to the translation in the language you selected.",
      ],
      closing:
        "Over time, we will keep improving this application and adding new features.",
    },
    screenshots: [
      "Ducktor translating text from English to Spanish.",
      "Ducktor marking spelling errors in English text and suggesting corrections.",
    ],
    screenshotDisclaimer:
      "Screenshots may be slightly outdated due to ongoing development.",
    features: [
      {
        title: "100% offline",
        text: "You only need an internet connection to download the models. After that, Ducktor works offline.",
      },
      {
        title: "Privacy first",
        text: "No accounts, no telemetry, no history. Your text and voice never leave your computer.",
      },
      {
        title: "Translation with local AI",
        text: "Type or dictate your text, then translate it with local AI models. Ducktor transcribes your speech and can read the result aloud, all on your computer.",
      },
      {
        title: "Offline spell check",
        text: "Check the spelling of your texts in English, Spanish, French, German and Italian with local dictionaries. Misspelled words are underlined, with suggestions you can apply with one click.",
      },
    ],
    status:
      "Ducktor is in alpha: it has been tested on Linux. Windows and macOS builds are available but not fully tested yet.",
    notices: {
      models: {
        title: "Translation models",
        text: "Translation quality depends on the models you download. We'll update the selection over time to offer more powerful and accurate models.",
      },
      alpha: {
        title: "Alpha version",
      },
    },
    downloadTitle: "Download",
    platforms: [
      {
        name: "Linux",
        packages: [
          { label: "deb", ariaLabel: "Download deb for Linux" },
          { label: "rpm", ariaLabel: "Download rpm for Linux" },
          { label: "tar.xz", ariaLabel: "Download tar.xz for Linux" },
          {
            label: "AppImage (portable)",
            ariaLabel: "Download AppImage (portable) for Linux",
          },
          { label: "flatpak", ariaLabel: "Download flatpak for Linux" },
        ],
      },
      {
        name: "Windows",
        packages: [
          {
            label: "zip (portable)",
            ariaLabel: "Download zip (portable) for Windows",
          },
        ],
      },
      {
        name: "macOS",
        packages: [
          { label: "dmg", ariaLabel: "Download dmg for macOS" },
          { label: "pkg", ariaLabel: "Download pkg for macOS" },
          {
            label: "zip (portable)",
            ariaLabel: "Download zip (portable) for macOS",
          },
        ],
      },
    ],
    source: "View the source code",
  },
  pluginLinks: {
    opencode: "Opencode",
    project: "View the full project on GitHub",
  },
  openaiUse: {
    title: "OpenAI Use (Opencode plugin)",
    description: {
      intro: {
        name: "OpenAI Use",
        beforeOpencode: " is a plugin for ",
        afterOpencode:
          " that shows your OpenAI (ChatGPT) subscription usage in real time.",
      },
      license: {
        lead: "This plugin is ",
        free: "free",
        joiner: " and ",
        openSource: "open source",
        rest: ".",
      },
      modesLead: "It has three ways to display the data:",
      modes: {
        fullscreen:
          "Full screen: shows your data with a progress bar in the sidebar panel.",
        condensed:
          "Condensed: when the sidebar is hidden, a single line above the composer shows each quota window with a reported percentage, such as the five-hour and seven-day windows. The remaining percentage is colored by severity, with the reset time in parentheses when available.",
        command: {
          before: "Using the ",
          after:
            " command: opens a modal window with your OpenAI quota details and a summary of the last 30 days of usage recorded by Opencode.",
        },
      },
    },
    notices: {
      compatibility: {
        title: "Compatibility",
        text: "Requires Opencode 2.2.3 or later. Earlier versions are not supported.",
      },
      alpha: {
        title: "Alpha version",
        text: "This software is in alpha and may contain bugs. The plugin sends no requests to models and consumes no tokens: to show the quota, it queries an OpenAI endpoint.",
      },
    },
    screenshots: [
      "The plugin in the Opencode session sidebar.",
      "The compact line: the five-hour window at 51% remaining, resetting in 2 hours 46 minutes, and the seven-day window at 59% remaining, resetting in 3 days 15 hours.",
      "The /openai-use command opening the quota details and the 30-day usage summary.",
    ],
    sidebarNote:
      "The sidebar shows your ChatGPT subscription usage and reset times. Click the heading to collapse or expand the quota panel. The display language is configurable and detected automatically; unsupported languages fall back to English.",
    screenshotDisclaimer:
      "Screenshots may be slightly outdated due to ongoing development.",
    features: [
      {
        title: "Quota in your sidebar",
        text: "ChatGPT subscription usage and reset times appear in the session sidebar, or as a compact line above the composer when the sidebar is hidden.",
      },
      {
        title: "Opt-in quota",
        text: "Quota reads are off by default. Enable the codexQuota option and sign in with a compatible ChatGPT login to see your remaining quota; without it, /openai-use still shows the recorded usage summary.",
      },
      {
        title: "30-day usage summary",
        text: "/openai-use opens the quota details plus a 30-day summary of the OpenAI tokens and estimated costs recorded by the connected Opencode server. Those estimates are separate from ChatGPT quota and billing.",
      },
      {
        title: "Privacy first",
        text: "No telemetry, no prompts sent to any model, and no files or databases read. The server's session stats are only fetched when you open the details, and the quota panel makes a single request with your stored ChatGPT login.",
      },
    ],
    installTitle: "Install",
    installLead:
      "The plugin is not published to npm and has no build step: Opencode loads the TypeScript source directly. The recommended install is the Git package:",
  },
  systemResources: {
    title: "System Resources (Opencode Plugin)",
    description: {
      intro: {
        name: "System Resources",
        beforeOpencode: " is a plugin for ",
        afterOpencode:
          " that shows live CPU, RAM, swap and GPU readings in the terminal interface. It is extremely useful when you run local models and need to see in real time which resources they consume without leaving Opencode.",
      },
      license: {
        lead: "This plugin is ",
        free: "free",
        joiner: " and ",
        openSource: "open source",
        rest: ".",
      },
      displayLead: "It has two ways to show the data:",
      displays: {
        sidebar:
          "Sidebar panel: in a wide terminal, the readings appear in the session sidebar as severity-colored bars with percentages.",
        condensed:
          "Compact line: in a narrow terminal, a one-line summary with the same severity-colored percentages appears above the field where you write your prompts.",
      },
    },
    notices: {
      compatibility: {
        title: "Compatibility",
        text: "Works only in the terminal: it renders inside Opencode's terminal interface; the desktop interface and web clients are not supported. Tested on Opencode 2.4.3 and 2.4.4.",
      },
      alpha: {
        title: "Alpha version",
        text: "This software is in alpha and may contain bugs.",
      },
      bugs: {
        title: "Bug reports",
        text: "Due to the huge variety of hardware and operating systems, you may run into bugs. If you find one, you can open an issue or a pull request on GitHub.",
      },
    },
    screenshots: [
      "The sidebar panel in a wide terminal: CPU model name, RAM and swap amounts, GPU name and severity-colored bars with percentages.",
      "The compact one-line summary above the composer in a narrow terminal, with severity-colored percentages.",
    ],
    features: [
      {
        title: "Real measurements only",
        text: "The plugin shows only values it actually measured from your operating system. When a platform does not report a field — for example swap on some systems — it simply does not appear: no placeholders and no invented numbers.",
      },
      {
        title: "Reads the machine running Opencode",
        text: "The sampler runs in the local Opencode process. With a remote Opencode server, the readings belong to the local machine running Opencode, not to the remote host; the plugin never asks the server for system metrics.",
      },
      {
        title: "Automatic display language",
        text: "The plugin detects the locale and shows English, Spanish or French; an explicit locale option can override the detection. The CPU, RAM, SWAP and GPU labels and the GiB unit stay invariant in every language.",
      },
      {
        title: "Private by design",
        text: "Only local system counters are read: no network requests, no telemetry, no prompts and no model calls. The plugin writes nothing, stores nothing and needs no elevated privileges.",
      },
    ],
    installTitle: "Install",
    installLead:
      "This plugin is not published to npm and has no build step: Opencode loads the TypeScript source directly and transpiles it at runtime. The recommended install is the tagged Git package:",
    reloadNote: {
      before: "After installing, start Opencode, or run ",
      after: " if Opencode is already running.",
    },
  },
  cbSkills: {
    title: "Celticbytes skills",
    description: {
      intro:
        "Celticbytes skills is a package of artificial intelligence skills and agents for software development.",
      summary: {
        beforeFree: "This package is completely ",
        free: "free",
        between: " and ",
        openSource: "open source",
        after:
          ". The skills work with any environment that supports the Agent Skills format, such as OpenCode, GitHub Copilot and Claude Code.",
      },
    },
    skillsTitle: "Skills",
    skillsLead:
      "Each skill gives your agent a ready-made workflow. The package includes:",
    skills: [
      {
        description:
          "Solve programming tasks iteratively with a plan–implement–verify loop.",
      },
      {
        description:
          "Audit and improve the SEO of a site, component or project, grounded in Google Search Central and Core Web Vitals.",
      },
      {
        description:
          "Audit and improve accessibility against WCAG 2.2, using Lighthouse and axe-core.",
      },
      {
        description:
          "Automatically benchmark different llama.cpp configurations and recommend the best one for your model and your computer.",
      },
      {
        description:
          "Teach any topic in a short, informative lesson based on reliable sources, with a rule for saving it as Markdown.",
      },
      {
        description:
          "Write a pull request title and body from the changes on the current branch.",
      },
      {
        description:
          "Build a throwaway clickable prototype of an app's screens: plain HTML/CSS/JS, no build step.",
      },
      {
        description:
          "Use a more capable model to write a step-by-step Markdown plan that a less capable model can execute.",
      },
    ],
    agentsTitle: "Agents",
    agentsLead: {
      workflow:
        "The coordinator and local-worker agents included in this project work together. The first uses a powerful model to design a plan, and the second implements it with a cheaper model, or even a local one.",
      example:
        "For example, you can use ChatGPT to prepare the plan and Qwen locally to execute it. That way you get a powerful model for planning without spending your ChatGPT quota on implementation tokens, which can help it last longer.",
      pair: "To make it work, install both agents: they need each other.",
    },
    agents: [
      {
        description:
          "Investigates the task, prepares the whole plan, delegates it to one local worker and reviews the finished result.",
      },
      {
        description:
          "Executes and checks each phase in order, reporting only completion or a blocker.",
      },
    ],
    installTitle: "Install",
    installLead:
      "The two commands below install the skills from this repository into the current project, which is the default target. They need Node.js 22.20 or newer.",
    installAllLabel: "Install all skills",
    installOneLabel: "Install one skill",
    agentsInstallTitle: "Install the agents",
    agentsInstall: {
      lead: "The agents are installed by manually copying the files into the agents folder of your harness (OpenCode, Claude, etc.).",
      projectIntro: "In OpenCode you can copy them into ",
      projectJoiner: " for a project install, or into ",
      globalTail:
        " for a global one. See the project README for more information about the other harnesses.",
      pairNote:
        "Remember that you must copy both agents (coordinator and local-worker), since they need each other to work.",
      caution:
        "Check that neither file already exists at the destination before copying.",
    },
    readmeLabel: "View the project README",
  },
  faq: {
    title: "Frequently asked questions",
    toc: "Questions index",
    backToIndex: "Back to index",
    groups: [
      {
        id: "general",
        title: "General",
        items: [
          {
            question: "Do you collect or use my data?",
            answer:
              "We don't collect or sell personal data. On this website, we only store your language and theme preferences on your own device.",
          },
          {
            question: "Why do some of our apps include ads?",
            answer:
              "Some of our applications are free, and ads help cover the costs of development and maintenance so the free version stays free.",
          },
        ],
      },
      {
        id: "meovies",
        title: "Meovies",
        items: [
          {
            question: "Where is my data stored?",
            // TODO: add the macOS data location once known.
            answer:
              "Meovies stores its data in the UserData folder on your system (Windows) or in ~/.config/meovies/ (Linux). If you uninstall the application manually, the files left in those locations are the leftovers you can delete for a complete cleanup.",
          },
        ],
      },
    ],
  },
  about: {
    portraitAlt: "Portrait of Stephane",
    intro: {
      beforeBrand: "My name is Stephane and I am the creator of ",
      afterBrand:
        ". I am a programmer and I currently live in Spain. I love video games, animals (especially dogs, since I am almost certain that cats have come to rule the planet) and horror series.",
    },
    paragraphs: [
      "Hello everyone!",
      "I love programming and I spend most of my time developing free and open source software. With the advances in artificial intelligence, programmers have doubled their productivity. In my case, that has given me more time and capacity to create some tools that I hope you will like. Over time, I hope the catalog keeps growing.",
      "I love free and open source software and I believe it is the future. My idea with this page is not to get rich, but to offer free software to people.",
      "All the software you will find on this page is free, with no malicious code, no telemetry and no restrictions. I would love everything to be open source, but developing and maintaining all this software requires a lot of time and money (servers, subscriptions, etc.). That is why some program might include advertising to help cover the costs, although that is not the case yet and I keep all this infrastructure running with my own money. I am happy to do it, because I like knowing that something I created has been useful to someone. So, if you use any program from this page that has ads, do not worry: it will remain free and I will not collect your data. The only thing that could happen is data collection by Google or another advertising company. Personally, I have no interest in your private data or your secret erotic photos.",
      "I send you a big hug and I hope you enjoy using my products as much as I have enjoyed creating them.",
    ],
    contactPrompt: "To get in touch with me, go to the contact page.",
  },
  contact: {
    lead: "Have a question, an idea or some feedback? Write to me with the form below, or reach me on LinkedIn.",
    linkedIn: "Find me on LinkedIn",
    opensInNewTab: "Opens in a new tab",
    formTitle: "Write to me",
    emailLabel: "Email",
    emailPlaceholder: "Enter your email address here…",
    messageLabel: "Message",
    messagePlaceholder: "Write your message here…",
    messageHint: "Up to {max} characters.",
    messageCountUnit: "characters",
    websiteLabel: "Website",
    submit: "Send message",
    noscriptNote:
      "This form needs JavaScript to send messages. You can still reach me on LinkedIn.",
    statusSending: "Sending your message…",
    statusInvalid:
      "The message was not sent. Please check the email address and the message, then try again.",
    statusThrottled:
      "Too many messages were sent from this connection. Please wait a minute and try again.",
    statusFailed:
      "The message could not be sent right now. Please try again later, or reach me on LinkedIn.",
    statusSuccess: "Thank you! Your message was sent.",
  },
  support: {
    title: "Support",
    intro:
      "The celticbytes projects are free, and keeping them free and maintained takes real work. If you find them useful, a voluntary contribution helps cover the costs of development and maintenance.",
    voluntary:
      "Contributions are entirely voluntary and help us develop and maintain these projects. They unlock no features, rewards or perks of any kind: every app stays free for everyone, exactly as it is today.",
    warning:
      "This page is under construction — contributions cannot be made yet.",
    previewNotice:
      "Payments are not enabled yet: the amount and the method below are only a preview of how contributing will work.",
    amountsTitle: "Choose an amount",
    otherAmount: "Other amount",
    customAmountLabel: "Your amount",
    customHint:
      "Minimum 2 EUR. You can use a comma or a point as the decimal separator.",
    customError:
      "Enter an amount of at least 2 EUR, with up to two decimal places.",
    methodsTitle: "Payment method",
    methods: {
      card: "Card",
      paypal: "PayPal",
      transfer: "Bank transfer",
    },
    contribute: "Contribute",
    ctaStatus:
      "Preview only: choosing an amount or a method never charges anything and never opens a payment page.",
    checkoutIntro:
      "Contributions are collected on a secure hosted payment page, where you choose the amount and the payment method. This website never sees or stores your payment details.",
    checkoutUnavailable:
      "Enable JavaScript and reload to open the secure payment page.",
  },
  footer: {
    copyright: "© 2026 celticbytes. All rights reserved.",
    about: "About me",
    faq: "FAQ",
    contact: "Contact",
    support: "Support",
  },
  theme: {
    toggleToLight: "Switch to light theme",
    toggleToDark: "Switch to dark theme",
    change: "Change theme",
  },
};
