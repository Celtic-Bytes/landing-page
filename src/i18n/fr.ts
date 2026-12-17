import type { Translations } from "./types";

export const fr: Translations = {
  meta: {
    title: "celticbytes — Applications gratuites et outils open source",
    description:
      "Découvrez des applications de bureau gratuites comme Meovies et Ducktor, ainsi que des plugins Opencode open source.",
    pageDescriptions: {
      about:
        "Stephane, le programmeur derrière celticbytes, crée des logiciels libres et open source et les partage avec le monde.",
      contact:
        "Contactez Stephane, le créateur de celticbytes : envoyez-lui un message avec le formulaire de contact ou via son profil LinkedIn public.",
      faq: "Réponses sur celticbytes : vie privée et collecte de données, pourquoi certaines applications contiennent des publicités et où Meovies stocke vos données.",
      meovies:
        "Meovies organise votre bibliothèque de films et séries sur votre propre machine. Logiciel de bureau gratuit, encore en développement.",
      ducktor:
        "Ducktor traduit et vérifie l'orthographe avec une IA locale. Gratuite et open source, l'application fonctionne hors ligne après le téléchargement d'un modèle.",
      openaiUse:
        "OpenAI Use est un plugin Opencode gratuit et open source avec un résumé d'utilisation sur 30 jours et un suivi optionnel du quota ChatGPT.",
      systemResources:
        "System Resources est un plugin Opencode gratuit et open source qui affiche en temps réel les lectures CPU, RAM, swap et GPU dans le terminal.",
      cbSkills:
        "Des Agent Skills libres et gratuits pour le développement logiciel, plus deux agents Opencode V2 qui séparent la planification de l'implémentation.",
      support:
        "Soutenez celticbytes par une contribution volontaire : aidez à développer et à maintenir des applications et des outils gratuits. Les contributions ne débloquent aucune fonctionnalité ni aucun avantage.",
    },
  },
  nav: {
    home: "Accueil de celticbytes",
    main: "Navigation principale",
    language: "Langue",
    software: "Logiciels",
    meovies: "Meovies",
    ducktor: "Ducktor",
    support: "Soutenir celticbytes",
  },
  skip: {
    target: "Aller au contenu principal",
  },
  hero: {
    title: "Du logiciel gratuit pour le monde.",
    lead: "Nous concevons et développons des applications gratuites, avec toutes les fonctionnalités déverrouillées, pour que le monde puisse en profiter.",
  },
  products: {
    adsTitle: "Gratuit avec publicités",
    ossTitle: "Gratuit, open source et sans publicité",
    free: "Gratuit",
    withAds: "Avec publicités",
    openSource: "Open source",
    forDevelopers: "Pour les développeurs",
    inDevelopment: "En développement",
    seeDetails: "Voir les détails",
    noScreenshot: "Capture d'écran à venir",
    dotsAria: "Afficher un produit",
    pauseLabel: "Mettre en pause le défilement automatique",
    meovies: {
      tagline:
        "Organisez votre bibliothèque de films et séries — tout reste sur votre machine.",
    },
    ducktor: {
      tagline:
        "Traduction et correction orthographique hors ligne grâce à l'IA locale. Vos mots restent sur votre ordinateur.",
    },
    openaiUse: {
      tagline:
        "Plugin pour Opencode qui affiche en temps réel la consommation de votre abonnement OpenAI (ChatGPT).",
    },
    systemResources: {
      tagline:
        "Plugin pour Opencode qui affiche en temps réel les lectures CPU, RAM, swap et GPU dans le terminal.",
    },
    cbSkills: {
      tagline:
        "Celticbytes skills est un paquet de skills et d'agents d'intelligence artificielle pour le développement logiciel.",
    },
  },
  meovies: {
    title: "Meovies",
    description: {
      lead: "Meovies est un logiciel de bureau ",
      free: "gratuit",
      mid: " pour Windows, Linux et Mac qui gère votre bibliothèque de films et de séries. Il recherche sur internet les métadonnées de vos titres puis réorganise votre bibliothèque. ",
      noTelemetry: "Il n'y a aucune télémétrie",
      tail: " : votre bibliothèque et ses données restent sur votre machine.",
    },
    warning:
      "En développement — Meovies n'est pas encore prêt pour un usage public.",
    status:
      "Meovies est toujours en construction. Quand il sera prêt, les versions pour Windows, Linux et macOS seront disponibles ci-dessous.",
    downloadTitle: "Télécharger",
    unavailable: "Pas encore disponible",
    unavailableText:
      "Meovies est encore en développement. Les liens de téléchargement pour Windows, Linux et macOS apparaîtront ici dès la première publication.",
    features: [
      {
        title: "Votre bibliothèque, organisée",
        text: "Meovies analyse les films et séries de votre ordinateur et renomme et réorganise vos fichiers dans une structure cohérente.",
      },
      {
        title: "Des métadonnées depuis internet",
        text: "Il recherche chez des fournisseurs en ligne les affiches, descriptions et détails de vos titres, pour que chaque entrée de votre bibliothèque soit complète.",
      },
      {
        title: "Films et séries",
        text: "Gérez les deux dans une même bibliothèque, jusqu'au niveau des saisons et des épisodes.",
      },
      {
        title: "Local et privé",
        text: "Votre bibliothèque et ses données restent sur votre machine. Internet n'est utilisé que pour consulter les métadonnées et les images de vos titres.",
      },
    ],
  },
  ducktor: {
    title: "Ducktor",
    description: {
      intro:
        "Ducktor est une application de bureau multiplateforme qui permet de traduire entre plusieurs langues et de vérifier l'orthographe.",
      freeLead: "Cette application est ",
      free: "gratuite",
      joinerFree: " et ",
      openSource: "open source",
      mid: ". À la première installation, vous devrez télécharger un ou plusieurs modèles d'IA de votre choix. Ensuite, l'application fonctionnera entièrement ",
      offline: "hors ligne",
      tail: " (sans connexion à Internet).",
      featuresLead: "Voici quelques autres fonctionnalités :",
      examples: [
        "Vous pouvez dicter du texte : Ducktor le transcrit automatiquement.",
        "Si vous le souhaitez, vous pouvez écouter le texte traduit dans la langue choisie.",
      ],
      closing:
        "Avec le temps, nous continuerons à améliorer cette application et à ajouter de nouvelles fonctionnalités.",
    },
    screenshots: [
      "Ducktor traduit un texte de l'anglais vers l'espagnol.",
      "Ducktor repère les fautes d'orthographe dans un texte en anglais et propose des corrections.",
    ],
    screenshotDisclaimer:
      "Ducktor évolue : les captures d'écran peuvent ne pas refléter la dernière version.",
    features: [
      {
        title: "100 % hors ligne",
        text: "Une connexion à Internet est nécessaire pour télécharger les modèles. Ducktor fonctionne ensuite hors ligne.",
      },
      {
        title: "La confidentialité d'abord",
        text: "Aucun compte, aucune télémétrie, aucun historique. Votre texte et votre voix ne quittent jamais votre ordinateur.",
      },
      {
        title: "Traduction par IA locale",
        text: "Saisissez ou dictez votre texte, puis traduisez-le avec des modèles d'IA locaux. Ducktor transcrit votre voix et peut vous lire le résultat à voix haute. Tout se passe sur votre ordinateur.",
      },
      {
        title: "Correction orthographique hors ligne",
        text: "Vérifiez l'orthographe de vos textes en anglais, espagnol, français, allemand et italien avec des dictionnaires locaux. Les mots mal orthographiés sont soulignés, avec des suggestions que vous pouvez appliquer d'un clic.",
      },
    ],
    status:
      "Ducktor est en phase alpha : il a été testé sous Linux. Des versions pour Windows et macOS sont disponibles mais pas encore entièrement testées.",
    notices: {
      models: {
        title: "Modèles de traduction",
        text: "La qualité des traductions dépend des modèles que vous téléchargez. Au fil du temps, nous proposerons des modèles plus performants et plus précis.",
      },
      alpha: {
        title: "Version alpha",
      },
    },
    downloadTitle: "Télécharger",
    platforms: [
      {
        name: "Linux",
        packages: [
          { label: "deb", ariaLabel: "Télécharger deb pour Linux" },
          { label: "rpm", ariaLabel: "Télécharger rpm pour Linux" },
          { label: "tar.xz", ariaLabel: "Télécharger tar.xz pour Linux" },
          {
            label: "AppImage (portable)",
            ariaLabel: "Télécharger AppImage (portable) pour Linux",
          },
          { label: "flatpak", ariaLabel: "Télécharger flatpak pour Linux" },
        ],
      },
      {
        name: "Windows",
        packages: [
          {
            label: "zip (portable)",
            ariaLabel: "Télécharger zip (portable) pour Windows",
          },
        ],
      },
      {
        name: "macOS",
        packages: [
          { label: "dmg", ariaLabel: "Télécharger dmg pour macOS" },
          { label: "pkg", ariaLabel: "Télécharger pkg pour macOS" },
          {
            label: "zip (portable)",
            ariaLabel: "Télécharger zip (portable) pour macOS",
          },
        ],
      },
    ],
    source: "Voir le code source",
  },
  pluginLinks: {
    opencode: "Opencode",
    project: "Voir le projet complet sur GitHub",
  },
  openaiUse: {
    title: "OpenAI Use (Opencode plugin)",
    description: {
      intro: {
        name: "OpenAI Use",
        beforeOpencode: " est un plugin pour ",
        afterOpencode:
          " qui affiche en temps réel la consommation de votre abonnement OpenAI (ChatGPT).",
      },
      license: {
        lead: "Ce plugin est ",
        free: "gratuit",
        joiner: " et ",
        openSource: "open source",
        rest: ".",
      },
      modesLead: "Il offre trois façons de visualiser les données :",
      modes: {
        fullscreen:
          "En plein écran : vos données s'affichent avec une barre de progression dans le panneau latéral.",
        condensed:
          "En mode réduit : quand le panneau latéral est masqué, une seule ligne au-dessus du champ de saisie affiche chaque période de quota dont le pourcentage est connu, par exemple celles de cinq heures et de sept jours. La couleur du pourcentage restant indique le niveau d'alerte, et le délai de réinitialisation figure entre parenthèses lorsqu'il est disponible.",
        command: {
          before: "En utilisant la commande ",
          after:
            " : ouvre une fenêtre modale avec les détails de votre quota OpenAI et un résumé des 30 derniers jours d'utilisation enregistrés par Opencode.",
        },
      },
    },
    notices: {
      compatibility: {
        title: "Compatibilité",
        text: "Nécessite Opencode 2.2.3 ou supérieur. Les versions antérieures ne sont pas prises en charge.",
      },
      alpha: {
        title: "Version alpha",
        text: "Ce logiciel est en phase alpha et peut contenir des bogues. Le plugin n'envoie aucune requête aux modèles et ne consomme aucun jeton : pour afficher le quota, il interroge un endpoint OpenAI.",
      },
    },
    screenshots: [
      "Le plugin dans la barre latérale de la session Opencode.",
      "La ligne compacte : 51 % de quota restant sur cinq heures (réinitialisation dans 2 heures et 46 minutes) et 59 % sur sept jours (réinitialisation dans 3 jours et 15 heures).",
      "La commande /openai-use ouvrant les détails du quota et le résumé d'utilisation sur 30 jours.",
    ],
    sidebarNote:
      "La barre latérale affiche la consommation de votre abonnement ChatGPT et les heures de réinitialisation. Cliquez sur l'en-tête pour replier ou déplier le panneau du quota. La langue d'affichage est configurable et détectée automatiquement, avec repli sur l'anglais pour les langues non prises en charge.",
    screenshotDisclaimer:
      "Les captures d'écran peuvent être légèrement obsolètes en raison du développement en cours.",
    features: [
      {
        title: "Quota dans votre barre latérale",
        text: "L'utilisation de votre abonnement ChatGPT et les heures de réinitialisation s'affichent dans la barre latérale de la session, ou en ligne compacte au-dessus du composeur quand la barre latérale est masquée.",
      },
      {
        title: "Quota facultatif",
        text: "La lecture du quota est désactivée par défaut. Activez l'option codexQuota et connectez-vous avec un compte ChatGPT compatible pour voir votre quota restant ; sans cela, /openai-use affiche toujours le résumé d'utilisation enregistré.",
      },
      {
        title: "Résumé d'utilisation sur 30 jours",
        text: "/openai-use ouvre les détails du quota et un résumé sur 30 jours des jetons OpenAI et coûts estimés enregistrés par le serveur Opencode connecté. Ces estimations sont distinctes du quota et de la facturation ChatGPT.",
      },
      {
        title: "La confidentialité d'abord",
        text: "Aucune télémétrie, aucun prompt envoyé à un modèle et aucun fichier ou base de données lu. Les statistiques de session du serveur ne sont consultées que lorsque vous ouvrez les détails, et le panneau de quota n'effectue qu'une seule requête avec votre connexion ChatGPT stockée.",
      },
    ],
    installTitle: "Installation",
    installLead:
      "Le plugin n'est pas publié sur npm et n'a aucune étape de compilation : Opencode charge la source TypeScript directement. L'installation recommandée est le paquet Git :",
  },
  systemResources: {
    title: "System Resources (Opencode Plugin)",
    description: {
      intro: {
        name: "System Resources",
        beforeOpencode: " est un plugin pour ",
        afterOpencode:
          " qui affiche en temps réel les lectures CPU, RAM, swap et GPU dans l'interface du terminal. Il est extrêmement utile si vous exécutez des modèles locaux et devez voir en temps réel quelles ressources ils consomment sans quitter Opencode.",
      },
      license: {
        lead: "Ce plugin est ",
        free: "gratuit",
        joiner: " et ",
        openSource: "open source",
        rest: ".",
      },
      displayLead: "Il offre deux façons de visualiser les données :",
      displays: {
        sidebar:
          "Panneau latéral : dans un terminal large, les lectures apparaissent dans la barre latérale de la session sous forme de barres colorées selon la sévérité, avec les pourcentages.",
        condensed:
          "Ligne compacte : dans un terminal étroit, un résumé sur une ligne avec les mêmes pourcentages colorés apparaît au-dessus du champ où vous écrivez vos prompts.",
      },
    },
    notices: {
      compatibility: {
        title: "Compatibilité",
        text: "Fonctionne uniquement dans le terminal : il s'affiche dans l'interface de terminal d'Opencode ; l'interface de bureau et les clients web ne sont pas pris en charge. Testé sur Opencode 2.4.3 et 2.4.4.",
      },
      alpha: {
        title: "Version alpha",
        text: "Ce logiciel est en phase alpha et peut contenir des bogues.",
      },
      bugs: {
        title: "Rapports de bogues",
        text: "En raison de l'immense variété de configurations matérielles et de systèmes d'exploitation, vous pouvez rencontrer des bogues. Si vous en trouvez un, vous pouvez ouvrir une issue ou une pull request sur GitHub.",
      },
    },
    screenshots: [
      "Le panneau latéral dans un terminal large : nom du processeur, quantités de RAM et de swap, nom du GPU et barres colorées selon la sévérité avec les pourcentages.",
      "Le résumé compact sur une ligne au-dessus du composeur dans un terminal étroit, avec des pourcentages colorés selon la sévérité.",
    ],
    features: [
      {
        title: "Uniquement des mesures réelles",
        text: "Le plugin n'affiche que des valeurs qu'il a réellement mesurées sur votre système d'exploitation. Si une plateforme ne signale pas un champ — par exemple la swap sur certains systèmes —, ce champ ne s'affiche tout simplement pas : aucun indicateur fictif et aucun nombre inventé.",
      },
      {
        title: "Lit la machine qui exécute Opencode",
        text: "L'échantillonneur s'exécute dans le processus local d'Opencode. Avec un serveur Opencode distant, les lectures concernent la machine locale qui exécute Opencode, et non l'hôte distant ; le plugin ne demande jamais de métriques système au serveur.",
      },
      {
        title: "Langue d'affichage automatique",
        text: "Le plugin détecte la langue du système et affiche l'anglais, l'espagnol ou le français ; une option de langue explicite peut remplacer la détection. Les libellés CPU, RAM, SWAP et GPU ainsi que l'unité GiB restent inchangés dans toutes les langues.",
      },
      {
        title: "La confidentialité d'abord",
        text: "Seuls les compteurs système locaux sont lus : aucune requête réseau, aucune télémétrie, aucun prompt et aucun appel à des modèles. Le plugin n'écrit rien, ne stocke rien et ne nécessite aucun privilège élevé.",
      },
    ],
    installTitle: "Installation",
    installLead:
      "Ce plugin n'est pas publié sur npm et n'a aucune étape de compilation : Opencode charge la source TypeScript directement et la transpile à l'exécution. L'installation recommandée est le paquet Git étiqueté :",
    reloadNote: {
      before: "Après l'installation, démarrez Opencode ou exécutez ",
      after: " si Opencode est déjà ouvert.",
    },
  },
  cbSkills: {
    title: "Celticbytes skills",
    description: {
      intro:
        "Celticbytes skills est un paquet de skills et d'agents d'intelligence artificielle pour le développement logiciel.",
      summary: {
        beforeFree: "Ce paquet est entièrement ",
        free: "gratuit",
        between: " et ",
        openSource: "open source",
        after:
          ". Les skills fonctionnent avec les environnements qui prennent en charge le format Agent Skills, comme OpenCode, GitHub Copilot et Claude Code.",
      },
    },
    skillsTitle: "Skills",
    skillsLead:
      "Chaque skill apporte à votre agent un flux de travail tout prêt. Le paquet comprend :",
    skills: [
      {
        description:
          "Résout des tâches de programmation de manière itérative selon un cycle planifier–implémenter–vérifier.",
      },
      {
        description:
          "Audite et améliore le SEO d'un site, d'un composant ou d'un projet, en s'appuyant sur Google Search Central et Core Web Vitals.",
      },
      {
        description:
          "Audite et améliore l'accessibilité selon WCAG 2.2, avec Lighthouse et axe-core.",
      },
      {
        description:
          "Teste automatiquement différentes configurations de llama.cpp et vous recommande la meilleure pour votre modèle et votre ordinateur.",
      },
      {
        description:
          "Enseigne n'importe quel sujet sous forme d'une leçon courte et didactique fondée sur des sources fiables, avec une règle pour l'enregistrer au format Markdown.",
      },
      {
        description:
          "Rédige le titre et le corps d'une pull request à partir des modifications de la branche actuelle.",
      },
      {
        description:
          "Crée un prototype cliquable jetable des écrans d'une app : HTML/CSS/JS brut, sans étape de compilation.",
      },
      {
        description:
          "Utilise un modèle plus capable pour rédiger un plan Markdown étape par étape qu'un modèle moins capable peut exécuter.",
      },
    ],
    agentsTitle: "Agents",
    agentsLead: {
      workflow:
        "Les agents coordinator et local-worker inclus dans ce projet travaillent ensemble. Le premier utilise un modèle puissant pour concevoir un plan et le second l'implémente avec un modèle plus économique, voire local.",
      example:
        "Par exemple, vous pouvez utiliser ChatGPT pour préparer le plan et Qwen en local pour l'exécuter. Vous profitez ainsi d'un modèle puissant pour planifier sans dépenser votre quota ChatGPT en tokens d'implémentation, ce qui peut vous aider à le faire durer plus longtemps.",
      pair: "Pour que cela fonctionne, installez les deux agents : ils ont besoin l'un de l'autre.",
    },
    agents: [
      {
        description:
          "Analyse la tâche, prépare le plan complet, le délègue à un seul worker local, puis examine le résultat final.",
      },
      {
        description:
          "Exécute et vérifie lui-même les phases dans l'ordre, et signale uniquement leur achèvement ou un blocage.",
      },
    ],
    installTitle: "Installation",
    installLead:
      "Les deux commandes suivantes installent les skills de ce dépôt dans le projet actuel, qui est la cible par défaut. Elles nécessitent Node.js 22.20 ou plus récent.",
    installAllLabel: "Installer toutes les skills",
    installOneLabel: "Installer une skill",
    agentsInstallTitle: "Installer les agents",
    agentsInstall: {
      lead: "Les agents s'installent en copiant manuellement les fichiers dans le dossier d'agents de votre harness (OpenCode, Claude, etc.).",
      projectIntro: "Dans OpenCode, vous pouvez les copier dans ",
      projectJoiner: " pour une installation par projet, ou dans ",
      globalTail:
        " pour une installation globale. Consultez le README du projet pour plus d'informations sur les autres harness.",
      pairNote:
        "Rappelez-vous que vous devez copier les deux agents (coordinator et local-worker), car ils ont besoin l'un de l'autre pour fonctionner.",
      caution:
        "Avant de les copier, vérifiez qu'aucun des deux fichiers n'existe déjà à la destination.",
    },
    readmeLabel: "Voir le README du projet",
  },
  faq: {
    title: "Questions fréquentes",
    toc: "Index des questions",
    backToIndex: "Retour à l'index",
    groups: [
      {
        id: "general",
        title: "Général",
        items: [
          {
            question: "Collectez-vous ou utilisez-vous mes données ?",
            answer:
              "Nous ne collectons ni ne vendons de données personnelles. Sur ce site, nous ne stockons que vos préférences de langue et de thème, sur votre propre appareil.",
          },
          {
            question:
              "Pourquoi certaines de nos applications contiennent-elles des publicités ?",
            answer:
              "Certaines de nos applications sont gratuites, et la publicité permet de couvrir les coûts de développement et de maintenance afin que la version gratuite le reste.",
          },
        ],
      },
      {
        id: "meovies",
        title: "Meovies",
        items: [
          {
            question: "Où sont stockées mes données ?",
            // TODO: add the macOS data location once known.
            answer:
              "Meovies stocke ses données dans le dossier UserData de votre système (Windows) ou dans ~/.config/meovies/ (Linux). Si vous désinstallez l'application manuellement, les fichiers restants dans ces emplacements sont les résidus que vous pouvez supprimer pour un nettoyage complet.",
          },
        ],
      },
    ],
  },
  about: {
    portraitAlt: "Portrait de Stephane",
    intro: {
      beforeBrand: "Je m'appelle Stephane et je suis le créateur de ",
      afterBrand:
        ". Je suis développeur et je vis actuellement en Espagne. J'adore les jeux vidéo, les animaux (en particulier les chiens, car je suis presque certain que les chats sont venus dominer la planète) et les séries d'horreur.",
    },
    paragraphs: [
      "Bonjour à tous !",
      "J'adore programmer et je passe la majeure partie de mon temps à développer des logiciels libres et gratuits. Grâce aux avancées de l'intelligence artificielle, les développeurs ont doublé leur productivité. Dans mon cas, cela m'a donné plus de temps et de capacité pour créer quelques outils que j'espère que vous apprécierez. Avec le temps, j'espère que le catalogue continuera de croître.",
      "J'adore le logiciel libre et gratuit et je crois que c'est l'avenir. Mon idée avec cette page n'est pas de devenir riche, mais d'offrir un logiciel gratuit aux gens.",
      "Tout le logiciel que vous trouverez sur cette page est gratuit, sans code malveillant, sans télémétrie et sans restrictions. J'aimerais bien que tout soit en code ouvert, mais développer et maintenir tout ce logiciel exige beaucoup de temps et d'argent (serveurs, abonnements, etc.). C'est pourquoi un programme pourrait inclure de la publicité pour aider à couvrir les coûts, même si ce n'est pas le cas pour l'instant et que je maintiens toute cette infrastructure avec mon argent personnel. Je le fais avec plaisir, car j'aime savoir que quelque chose que j'ai créé a été utile à quelqu'un. Donc, si vous utilisez un programme de cette page qui contient de la publicité, ne vous inquiétez pas : il restera gratuit et je ne collecterai pas vos données. La seule chose qui pourrait exister est la collecte de données par Google ou une autre entreprise de publicité. Personnellement, je n'ai aucun intérêt pour vos données privées ni pour vos photos érotiques secrètes.",
      "Je vous embrasse fort et j'espère que vous prendrez plaisir à utiliser mes produits autant que j'en ai pris à les créer.",
    ],
    contactPrompt: "Pour me contacter, rendez-vous sur la page de contact.",
  },
  contact: {
    lead: "Une question, une idée ou un commentaire ? Écrivez-moi avec le formulaire ci-dessous, ou retrouvez-moi sur LinkedIn.",
    linkedIn: "Retrouvez-moi sur LinkedIn",
    opensInNewTab: "S'ouvre dans un nouvel onglet",
    formTitle: "Écrivez-moi",
    emailLabel: "Adresse e-mail",
    emailPlaceholder: "Saisissez votre adresse e-mail ici…",
    messageLabel: "Message",
    messagePlaceholder: "Écrivez votre message ici…",
    messageHint: "{max} caractères maximum.",
    messageCountUnit: "caractères",
    websiteLabel: "Site web",
    submit: "Envoyer le message",
    noscriptNote:
      "Ce formulaire a besoin de JavaScript pour envoyer des messages. Vous pouvez toujours me contacter sur LinkedIn.",
    statusSending: "Envoi de votre message…",
    statusInvalid:
      "Le message n'a pas pu être envoyé. Vérifiez l'adresse e-mail et le message, puis réessayez.",
    statusThrottled:
      "Trop de messages ont été envoyés depuis cette connexion. Patientez une minute et réessayez.",
    statusFailed:
      "Le message n'a pas pu être envoyé pour le moment. Réessayez plus tard ou contactez-moi sur LinkedIn.",
    statusSuccess: "Merci ! Votre message a été envoyé.",
  },
  support: {
    title: "Soutien",
    intro:
      "Les projets celticbytes sont gratuits, et les maintenir gratuits et à jour demande un vrai travail. S'ils vous sont utiles, une contribution volontaire nous aide à couvrir les coûts de développement et de maintenance.",
    voluntary:
      "Les contributions sont entièrement volontaires et nous aident à développer et à maintenir ces projets. Elles ne débloquent aucune fonctionnalité, aucune récompense ni aucun avantage : toutes les applications resteront gratuites pour tout le monde, exactement comme aujourd'hui.",
    warning:
      "Cette page est en construction : aucune contribution n'est encore possible.",
    previewNotice:
      "Les paiements ne sont pas encore actifs : le montant et le mode de paiement ci-dessous ne sont qu'un aperçu du futur processus de contribution.",
    amountsTitle: "Choisissez un montant",
    otherAmount: "Autre montant",
    customAmountLabel: "Votre montant",
    customHint:
      "Minimum 2 EUR. Vous pouvez utiliser la virgule ou le point comme séparateur décimal.",
    customError:
      "Saisissez un montant d'au moins 2 EUR, avec au plus deux décimales.",
    methodsTitle: "Mode de paiement",
    methods: {
      card: "Carte",
      paypal: "PayPal",
      transfer: "Virement bancaire",
    },
    contribute: "Contribuer",
    ctaStatus:
      "Aperçu uniquement : choisir un montant ou un mode de paiement ne débite jamais rien et n'ouvre aucune page de paiement.",
    checkoutIntro:
      "Les contributions sont versées sur une page de paiement sécurisée et hébergée, où vous choisissez le montant et le moyen de paiement. Ce site web ne voit ni ne conserve jamais les données de votre paiement.",
    checkoutUnavailable:
      "Activez JavaScript et rechargez la page pour ouvrir la page de paiement sécurisée.",
  },
  footer: {
    copyright: "© 2026 celticbytes. Tous droits réservés.",
    about: "À propos de moi",
    faq: "FAQ",
    contact: "Contact",
    support: "Soutien",
  },
  theme: {
    toggleToLight: "Passer au thème clair",
    toggleToDark: "Passer au thème sombre",
    change: "Changer de thème",
  },
};
