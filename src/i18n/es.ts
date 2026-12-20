import type { Translations } from "./types";

export const es: Translations = {
  meta: {
    title: "celticbytes — Apps gratuitas y herramientas de código abierto",
    description:
      "Explora aplicaciones de escritorio gratuitas como Meovies y Ducktor, además de plugins de Opencode de código abierto.",
    pageDescriptions: {
      about:
        "Stephane, el programador detrás de celticbytes, crea software libre y de código abierto y lo comparte con el mundo.",
      contact:
        "Contacta con Stephane, el creador de celticbytes: envíale un mensaje con el formulario de contacto o a través de su perfil público de LinkedIn.",
      faq: "Respuestas sobre celticbytes: privacidad y recopilación de datos, por qué algunas aplicaciones incluyen anuncios y dónde guarda Meovies tus datos.",
      meovies:
        "Meovies organiza tu biblioteca de películas y series en tu propio equipo. Software de escritorio gratuito, aún en desarrollo.",
      ducktor:
        "Ducktor traduce y corrige la ortografía con IA local. Gratuito y de código abierto; funciona offline tras descargar un modelo.",
      openaiUse:
        "OpenAI Use es un plugin gratuito y de código abierto para Opencode con un resumen de uso de 30 días y lecturas automáticas de la cuota de ChatGPT.",
      systemResources:
        "System Resources es un plugin gratuito y de código abierto para Opencode que muestra en tiempo real las lecturas de CPU, RAM, swap y GPU en la terminal.",
      cbSkills:
        "Skills de código abierto para desarrollar software y dos agentes para OpenCode V2 que separan la planificación de la implementación.",
      support:
        "Apoya celticbytes con una contribución voluntaria: ayuda a desarrollar y mantener aplicaciones y herramientas gratuitas. Las contribuciones no desbloquean funciones ni ventajas.",
    },
  },
  nav: {
    home: "Inicio de celticbytes",
    main: "Navegación principal",
    language: "Idioma",
    software: "Software",
    meovies: "Meovies",
    ducktor: "Ducktor",
    support: "Apoya nuestros proyectos",
  },
  skip: {
    target: "Saltar al contenido principal",
  },
  hero: {
    title: "Software gratuito para el mundo.",
    lead: "Diseñamos y desarrollamos aplicaciones gratuitas con todas las funcionalidades desbloqueadas para que el mundo pueda disfrutarlas.",
  },
  products: {
    adsTitle: "Gratis con publicidad",
    ossTitle: "Gratis, de código abierto y sin publicidad",
    free: "Gratis",
    withAds: "Con publicidad",
    openSource: "Código abierto",
    forDevelopers: "Para desarrolladores",
    inDevelopment: "En desarrollo",
    seeDetails: "Ver detalles",
    noScreenshot: "Captura de pantalla próximamente",
    dotsAria: "Mostrar un producto",
    pauseLabel: "Pausar el desplazamiento automático",
    meovies: {
      tagline:
        "Organiza tu biblioteca de películas y series — todo se queda en tu equipo.",
    },
    ducktor: {
      tagline:
        "Traductor y corrector ortográfico offline con IA local. Tus palabras nunca salen de tu ordenador.",
    },
    openaiUse: {
      tagline:
        "Plugin para Opencode que muestra el consumo en tiempo real de tu suscripción de OpenAI (ChatGPT).",
    },
    systemResources: {
      tagline:
        "Plugin para Opencode que muestra en tiempo real las lecturas de CPU, RAM, swap y GPU en la terminal.",
    },
    cbSkills: {
      tagline:
        "Celticbytes skills es un paquete de skills y agentes de inteligencia artificial para el desarrollo de software.",
    },
  },
  meovies: {
    title: "Meovies",
    description: {
      lead: "Meovies es un software ",
      free: "gratuito",
      mid: " para escritorio (Windows, Linux y Mac) para gestionar tu biblioteca de películas y series. Busca los metadatos de tus títulos en internet y luego reorganiza tu biblioteca. ",
      noTelemetry: "No hay telemetría",
      tail: ": tu biblioteca y sus datos se quedan en tu propio equipo.",
    },
    warning: "En desarrollo — Meovies aún no está listo para el uso público.",
    status:
      "Meovies sigue en construcción. Cuando esté listo, las versiones para Windows, Linux y macOS estarán disponibles más abajo.",
    downloadTitle: "Descargar",
    unavailable: "Aún no disponible",
    unavailableText:
      "Meovies sigue en desarrollo. Los enlaces de descarga para Windows, Linux y macOS aparecerán aquí cuando se publique la primera versión.",
    features: [
      {
        title: "Tu biblioteca, organizada",
        text: "Meovies escanea las películas y series de tu ordenador y renombra y reorganiza tus archivos en una estructura coherente.",
      },
      {
        title: "Metadatos desde internet",
        text: "Busca en proveedores en línea pósters, descripciones y detalles de tus títulos, para que cada entrada de tu biblioteca esté completa.",
      },
      {
        title: "Películas y series",
        text: "Gestiona ambas en una única biblioteca, hasta el nivel de temporada y episodio.",
      },
      {
        title: "Local y privado",
        text: "Tu biblioteca y sus datos se guardan en tu propio equipo. Internet solo se usa para consultar metadatos e imágenes de tus títulos.",
      },
    ],
  },
  ducktor: {
    title: "Ducktor",
    description: {
      intro:
        "Ducktor es una aplicación de escritorio multiplataforma que sirve para traducir entre varios idiomas y revisar la ortografía.",
      freeLead: "Esta aplicación es ",
      free: "gratuita",
      joinerFree: " y de ",
      openSource: "código abierto",
      mid: ". La primera vez que la instales, deberás descargar el modelo de IA que más te guste (o varios). Después, funcionará totalmente ",
      offline: "offline",
      tail: " (sin necesidad de internet).",
      featuresLead: "Además, ofrece otras funciones, como las siguientes:",
      examples: [
        "Puedes dictarle el texto para que lo escriba automáticamente.",
        "Si lo deseas, puedes escuchar el texto traducido en el idioma elegido.",
      ],
      closing:
        "Con el tiempo, iremos mejorando esta aplicación y añadiendo nuevas funcionalidades.",
    },
    screenshots: [
      "Ducktor traduciendo un texto en inglés al español.",
      "Ducktor comprobando la ortografía de un texto en inglés, con los errores y sus sugerencias.",
    ],
    screenshotDisclaimer:
      "Las capturas de pantalla pueden estar algo desactualizadas por el desarrollo continuo.",
    features: [
      {
        title: "100% sin conexión",
        text: "Solo necesitas internet la primera vez, para descargar los modelos. Después, Ducktor funciona sin ninguna red.",
      },
      {
        title: "La privacidad primero",
        text: "Sin cuentas, sin telemetría, sin historial. Tu texto y tu voz nunca salen de tu ordenador.",
      },
      {
        title: "Traducción con IA local",
        text: "Escribe o dicta tu texto y tradúcelo con modelos de IA locales. Tu voz se transcribe localmente y puedes escuchar el resultado en voz alta con una voz local.",
      },
      {
        title: "Corrección ortográfica offline",
        text: "Revisa la ortografía de tus textos en inglés, español, francés, alemán e italiano con diccionarios locales. Las palabras mal escritas se subrayan, con sugerencias que puedes aplicar con un clic.",
      },
    ],
    status:
      "Ducktor está en fase alfa: ha sido probado en Linux. Hay versiones para Windows y macOS, pero aún no están completamente probadas.",
    notices: {
      models: {
        title: "Modelos de traducción",
        text: "La calidad de las traducciones dependerá de los modelos que descargues. Con el paso del tiempo se irán actualizando las opciones para ofrecer modelos más potentes y precisos.",
      },
      alpha: {
        title: "Versión alfa",
      },
    },
    downloadTitle: "Descargar",
    platforms: [
      {
        name: "Linux",
        packages: [
          { label: "deb", ariaLabel: "Descargar deb para Linux" },
          { label: "rpm", ariaLabel: "Descargar rpm para Linux" },
          { label: "tar.xz", ariaLabel: "Descargar tar.xz para Linux" },
          {
            label: "AppImage (portable)",
            ariaLabel: "Descargar AppImage (portable) para Linux",
          },
          { label: "flatpak", ariaLabel: "Descargar flatpak para Linux" },
        ],
      },
      {
        name: "Windows",
        packages: [
          {
            label: "zip (portable)",
            ariaLabel: "Descargar zip (portable) para Windows",
          },
        ],
      },
      {
        name: "macOS",
        packages: [
          { label: "dmg", ariaLabel: "Descargar dmg para macOS" },
          { label: "pkg", ariaLabel: "Descargar pkg para macOS" },
          {
            label: "zip (portable)",
            ariaLabel: "Descargar zip (portable) para macOS",
          },
        ],
      },
    ],
    source: "Ver el código fuente",
  },
  pluginLinks: {
    opencode: "Opencode",
    project: "Ver proyecto completo en Github",
  },
  openaiUse: {
    title: "OpenAI Use (Opencode plugin)",
    description: {
      intro: {
        name: "OpenAI Use",
        beforeOpencode: " es un plugin para ",
        afterOpencode:
          " que muestra el consumo de tu suscripción de OpenAI (ChatGPT), actualizado automáticamente.",
      },
      license: {
        lead: "Este plugin es ",
        free: "gratuito",
        joiner: " y ",
        openSource: "de código abierto",
        rest: ".",
      },
      modesLead: "Tiene tres formas de visualizar los datos:",
      modes: {
        fullscreen:
          "En pantalla completa: muestra tus datos con una barra de progreso en el panel lateral.",
        condensed:
          "Vista compacta: cuando la barra lateral está oculta, una sola línea encima del campo de escritura muestra cada periodo de cuota con un porcentaje conocido, como el de cinco horas y el de siete días. El color del porcentaje restante indica el nivel de alerta. Si se conoce el tiempo de reinicio, se muestra entre paréntesis.",
        command: {
          before: "Usando el comando ",
          after:
            ": abre una ventana modal con los detalles de tu cuota de OpenAI y un resumen de los últimos 30 días de uso registrado por Opencode.",
        },
      },
    },
    notices: {
      compatibility: {
        title: "Compatibilidad",
        text: "Requiere Opencode 2.2.3 o superior. No es compatible con versiones anteriores.",
      },
      alpha: {
        title: "Versión alfa",
        text: "Este software está en fase alfa y puede contener fallos. El plugin no envía peticiones a modelos ni consume tokens: para mostrar la cuota, consulta un endpoint de OpenAI.",
      },
    },
    screenshots: [
      "El plugin en la barra lateral de la sesión de Opencode.",
      "La línea compacta: la cuota de cinco horas tiene un 51 % restante (reinicio en 2 horas y 46 minutos) y la de siete días, un 59 % restante (reinicio en 3 días y 15 horas).",
      "El comando /openai-use abriendo los detalles de la cuota y el resumen de uso de 30 días.",
    ],
    sidebarNote:
      "La barra lateral muestra el consumo de tu suscripción de ChatGPT y las horas de reinicio. Haz clic en el encabezado para plegar o desplegar el panel de cuota. El idioma de visualización es configurable: se detecta automáticamente y, si no es compatible, se usa inglés.",
    screenshotDisclaimer:
      "Las capturas de pantalla pueden estar algo desactualizadas por el desarrollo continuo.",
    features: [
      {
        title: "Cuota en tu barra lateral",
        text: "El uso de tu suscripción de ChatGPT y las horas de reinicio aparecen en la barra lateral de la sesión, o como una línea compacta sobre el compositor cuando la barra lateral está oculta.",
      },
      {
        title: "Cuota automática",
        text: "La lectura de la cuota es automática: con un inicio de sesión de ChatGPT compatible guardado por Opencode, tu cuota restante aparece sin ninguna opción que configurar. Si no se encuentra ninguno, el plugin explica los pasos para iniciar sesión (/connect → OpenAI → Codex), y /openai-use sigue mostrando el resumen de uso registrado. Cuando una actualización falla, la última lectura permanece visible — marcada como obsoleta — durante los dos primeros fallos transitorios; en el tercero aparece un motivo concreto.",
      },
      {
        title: "Resumen de uso de 30 días",
        text: "/openai-use abre los detalles de la cuota y un resumen de 30 días de los tokens de OpenAI y costes estimados registrados por el servidor de Opencode conectado. Esas estimaciones son independientes de la cuota y la facturación de ChatGPT.",
      },
      {
        title: "La privacidad primero",
        text: "Sin telemetría, sin prompts enviados a ningún modelo y sin archivos ni bases de datos leídos. Las estadísticas de sesión del servidor solo se consultan al abrir los detalles, y el panel de cuota realiza una única petición por actualización con el inicio de sesión de ChatGPT guardado por Opencode.",
      },
    ],
    installTitle: "Instalación",
    installLead:
      "El plugin no se publica en npm y no tiene un paso de compilación: Opencode carga el código TypeScript directamente. La instalación recomendada es el paquete Git:",
  },
  systemResources: {
    title: "System Resources (Opencode Plugin)",
    description: {
      intro: {
        name: "System Resources",
        beforeOpencode: " es un plugin para ",
        afterOpencode:
          " que muestra en tiempo real las lecturas de CPU, RAM, swap y GPU en la terminal. Es extremadamente útil si ejecutas modelos locales y necesitas ver en tiempo real qué recursos consumen sin salir de Opencode.",
      },
      license: {
        lead: "Este plugin es ",
        free: "gratuito",
        joiner: " y ",
        openSource: "de código abierto",
        rest: ".",
      },
      displayLead: "Tiene dos formas de visualizar los datos:",
      displays: {
        sidebar:
          "Panel lateral: en un terminal ancho, las lecturas aparecen en la barra lateral de la sesión como barras con colores según la severidad y porcentajes.",
        condensed:
          "Línea compacta: en un terminal estrecho, un resumen de una línea con los mismos porcentajes aparece encima del campo donde escribes los prompts.",
      },
    },
    notices: {
      compatibility: {
        title: "Compatibilidad",
        text: "Funciona solo en el terminal: aparece dentro de la interfaz de terminal de Opencode; la interfaz de escritorio y los clientes web no son compatibles. Probado en Opencode 2.4.3 y 2.4.4.",
      },
      alpha: {
        title: "Versión alfa",
        text: "Este software está en fase alfa y puede contener fallos.",
      },
      bugs: {
        title: "Reportes de fallos",
        text: "Debido a la enorme variedad de hardware y de sistemas operativos que existen, es posible que encuentres algún fallo. Si encuentras alguno, puedes abrir una issue o un pull request en GitHub.",
      },
    },
    screenshots: [
      "El panel lateral en un terminal ancho: nombre de la CPU, cantidades de RAM y swap, nombre de la GPU y barras con colores según la severidad y porcentajes.",
      "El resumen compacto de una línea encima del campo de prompts en un terminal estrecho, con porcentajes con colores según la severidad.",
    ],
    features: [
      {
        title: "Solo medidas reales",
        text: "El plugin muestra únicamente valores que ha medido realmente de tu sistema operativo. Si una plataforma no informa de un campo — por ejemplo, la swap en algunos sistemas —, ese campo simplemente no aparece: sin marcadores de posición ni números inventados.",
      },
      {
        title: "Lee la máquina que ejecuta Opencode",
        text: "El muestreador se ejecuta en el proceso local de Opencode. Con un servidor Opencode remoto, las lecturas corresponden a la máquina local que ejecuta Opencode, no al host remoto; el plugin nunca pide métricas del sistema al servidor.",
      },
      {
        title: "Idioma de visualización automático",
        text: "El plugin detecta el idioma local y muestra inglés, español o francés; una opción de idioma explícita puede anular la detección. Las etiquetas CPU, RAM, SWAP y GPU y la unidad GiB se mantienen invariantes en todos los idiomas.",
      },
      {
        title: "La privacidad primero",
        text: "Solo se leen contadores del sistema local: sin peticiones de red, sin telemetría, sin prompts ni llamadas a modelos. El plugin no escribe nada, no guarda nada y no necesita privilegios elevados.",
      },
    ],
    installTitle: "Instalación",
    installLead:
      "El plugin no se publica en npm y no tiene un paso de compilación: Opencode carga el código TypeScript directamente y lo transpila en tiempo de ejecución. La instalación recomendada es el paquete Git etiquetado:",
    reloadNote: {
      before: "Después de instalar, inicia Opencode o ejecuta ",
      after: " si Opencode ya está abierto.",
    },
  },
  cbSkills: {
    title: "Celticbytes skills",
    description: {
      intro:
        "Celticbytes skills es un paquete de skills y agentes de inteligencia artificial para el desarrollo de software.",
      summary: {
        beforeFree: "Este paquete es totalmente ",
        free: "gratuito",
        between: " y de ",
        openSource: "código abierto",
        after:
          ". Las skills funcionan con los entornos que admiten el formato Agent Skills, como OpenCode, GitHub Copilot y Claude Code.",
      },
    },
    skillsTitle: "Skills",
    skillsLead:
      "Cada skill aporta a tu agente un flujo de trabajo ya preparado. El paquete incluye:",
    skills: [
      {
        description:
          "Resuelve tareas de programación de forma iterativa con un ciclo de planificar–implementar–verificar.",
      },
      {
        description:
          "Audita y mejora el SEO de un sitio, un componente o un proyecto, con base en Google Search Central y Core Web Vitals.",
      },
      {
        description:
          "Audita y mejora la accesibilidad según WCAG 2.2, usando Lighthouse y axe-core.",
      },
      {
        description:
          "Prueba automáticamente distintas configuraciones de llama.cpp y te recomienda la mejor para tu modelo y tu ordenador.",
      },
      {
        description:
          "Enseña cualquier tema a partir de fuentes fiables como una lección breve y didáctica, con una regla para guardarla en Markdown.",
      },
      {
        description:
          "Escribe el título y el cuerpo de una pull request a partir de los cambios de la rama actual.",
      },
      {
        description:
          "Crea un prototipo clicable desechable de las pantallas de una app: HTML/CSS/JS sin pasos de compilación.",
      },
      {
        description:
          "Crea capturas de tu producto para poder usarlas en web, documentación, etc.",
      },
      {
        description:
          "Usa un modelo más capaz para escribir un plan paso a paso en Markdown que un modelo menos capaz pueda ejecutar.",
      },
    ],
    agentsTitle: "Agentes",
    agentsLead: {
      workflow:
        "Los agentes coordinator y local-worker incluidos en este proyecto trabajan juntos. El primero usa un modelo potente que se encarga de diseñar un plan y el segundo lo implementa con un modelo más económico o incluso local.",
      example:
        "Por ejemplo, puedes usar ChatGPT para preparar el plan y Qwen en local para ejecutarlo. Así aprovechas un modelo potente para planificar sin gastar la cuota de ChatGPT en los tokens de implementación, lo que puede ayudarte a que dure más.",
      pair: "Para que funcione, instala ambos agentes: se necesitan mutuamente.",
    },
    agents: [
      {
        description:
          "Investiga la tarea, prepara el plan completo, lo delega en un solo worker local y revisa el resultado terminado.",
      },
      {
        description:
          "Ejecuta y autoverifica las fases en orden, e informa solo de la finalización o de un bloqueo.",
      },
    ],
    installTitle: "Instalación",
    installLead:
      "Los dos comandos siguientes instalan las skills de este repositorio en el proyecto actual, que es el destino por defecto. Necesitan Node.js 22.20 o posterior.",
    installAllLabel: "Instalar todas las skills",
    installOneLabel: "Instalar una skill",
    agentsInstallTitle: "Instalar los agentes",
    agentsInstall: {
      lead: "Los agentes se instalan copiando manualmente los archivos a la carpeta de agentes de tu harness (OpenCode, Claude, etc.).",
      projectIntro: "En OpenCode puedes copiarlos en ",
      projectJoiner: " para una instalación por proyecto, o en ",
      globalTail:
        " para una instalación global. Consulta el README del proyecto para más información sobre los otros harness.",
      pairNote:
        "Recuerda que debes copiar ambos agentes (coordinator y local-worker), ya que se necesitan mutuamente para funcionar.",
      caution:
        "Antes de copiarlos, comprueba que ninguno de los dos archivos exista ya en el destino.",
    },
    readmeLabel: "Ver el README del proyecto",
  },
  faq: {
    title: "Preguntas frecuentes",
    toc: "Índice de preguntas",
    backToIndex: "Volver al índice",
    groups: [
      {
        id: "general",
        title: "General",
        items: [
          {
            question: "¿Recopiláis o utilizáis mis datos?",
            answer:
              "No recopilamos ni vendemos datos personales. En esta web únicamente guardamos tus preferencias de idioma y tema en tu propio dispositivo.",
          },
          {
            question:
              "¿Por qué algunas de nuestras aplicaciones incluyen publicidad?",
            answer:
              "Algunas de nuestras aplicaciones son gratuitas, y la publicidad ayuda a cubrir los costes de desarrollo y mantenimiento, de modo que la versión gratuita siga siéndolo.",
          },
        ],
      },
      {
        id: "meovies",
        title: "Meovies",
        items: [
          {
            question: "¿Dónde se guardan mis datos?",
            // TODO: add the macOS data location once known.
            answer:
              "Meovies guarda sus datos en la carpeta UserData de tu sistema (Windows) o en ~/.config/meovies/ (Linux). Si desinstalas la aplicación manualmente, los archivos que queden en esas ubicaciones son los restos que puedes borrar para una limpieza completa.",
          },
        ],
      },
    ],
  },
  about: {
    portraitAlt: "Retrato de Stephane",
    intro: {
      beforeBrand: "Me llamo Stephane y soy el creador de ",
      afterBrand:
        ". Soy programador y actualmente vivo en España. Me encantan los videojuegos, los animales (en especial los perros, ya que estoy casi seguro de que los gatos han venido a dominar el planeta) y las series de terror.",
    },
    paragraphs: [
      "¡Hola a todos!",
      "Me encanta programar y paso la mayor parte de mi tiempo desarrollando software libre y gratuito. Con los avances de la inteligencia artificial, los programadores han duplicado su productividad. En mi caso, eso me ha dado más tiempo y capacidad para crear algunas herramientas que espero que os gusten. Con el tiempo, espero que el catálogo siga creciendo.",
      "Me encanta el software libre y gratuito y creo que es el futuro. Mi idea con esta página no es hacerme rico, sino ofrecer software gratuito a la gente.",
      "Todo el software que vais a encontrar en esta página es gratuito, sin código malicioso, sin telemetría y sin restricciones. Aunque me encantaría que todo fuera de código abierto, desarrollar y mantener todo este software requiere mucho tiempo y dinero (servidores, suscripciones, etc.). Por eso, algún programa podría incluir publicidad para ayudar a cubrir los costes, aunque por ahora no es así y mantengo toda esta infraestructura con mi dinero personal. Lo hago encantado, porque me gusta saber que algo que he creado le ha resultado útil a alguien. Así que, si usáis algún programa de esta página que tenga publicidad, no os preocupéis: seguirá siendo gratuito y yo no recogeré vuestros datos. Lo único que podría haber es la recogida de datos por parte de Google o de otra empresa de publicidad. Personalmente, no tengo interés en vuestros datos privados ni en vuestras fotos eróticas secretas.",
      "Os mando un fuerte abrazo y espero que disfrutéis usando mis productos tanto como yo he disfrutado creándolos.",
    ],
    contactPrompt: "Para contactar conmigo, ve a la página de contacto.",
  },
  contact: {
    lead: "¿Tienes una pregunta, una idea o algún comentario? Escríbeme con el formulario de abajo, o contáctame en LinkedIn.",
    linkedIn: "Encuéntrame en LinkedIn",
    opensInNewTab: "Se abre en una pestaña nueva",
    formTitle: "Escríbeme",
    emailLabel: "Correo electrónico",
    emailPlaceholder: "Introduce tu correo electrónico aquí…",
    messageLabel: "Mensaje",
    messagePlaceholder: "Escribe tu mensaje aquí…",
    messageHint: "Hasta {max} caracteres.",
    messageCountUnit: "caracteres",
    websiteLabel: "Sitio web",
    submit: "Enviar mensaje",
    noscriptNote:
      "Este formulario necesita JavaScript para enviar mensajes. Todavía puedes contactarme en LinkedIn.",
    statusSending: "Enviando tu mensaje…",
    statusInvalid:
      "No se ha podido enviar el mensaje. Revisa la dirección de correo y el mensaje, e inténtalo de nuevo.",
    statusThrottled:
      "Se han enviado demasiados mensajes desde esta conexión. Espera un minuto e inténtalo de nuevo.",
    statusFailed:
      "No se ha podido enviar el mensaje en este momento. Inténtalo más tarde o contáctame en LinkedIn.",
    statusSuccess: "¡Gracias! Tu mensaje se ha enviado.",
  },
  support: {
    title: "Apoyo",
    intro:
      "Los proyectos de celticbytes son gratuitos, y mantenerlos gratuitos y al día requiere un trabajo real. Si te resultan útiles, una contribución voluntaria nos ayuda a cubrir los costes de desarrollo y mantenimiento.",
    voluntary:
      "Las contribuciones son totalmente voluntarias y nos ayudan a desarrollar y mantener estos proyectos. No desbloquean funciones, recompensas ni ningún tipo de ventaja: todas las aplicaciones seguirán siendo gratuitas para todo el mundo, tal y como son hoy.",
    warning:
      "Esta página está en construcción: todavía no se puede contribuir.",
    contribute: "Clic aquí para apoyarnos",
    thanks: "Muchas gracias",
    checkoutIntro:
      "Elige el importe y el método de pago en una página segura. El enlace de pago se abre en una pestaña nueva.",
    notices: {
      paymentData: {
        title: "Seguridad y privacidad",
        text: "Vas a ser redirigido a una página segura. Nosotros no almacenamos ni recibimos ninguna información del pago.",
      },
    },
    checkoutUnavailable:
      "Activa JavaScript y recarga la página para continuar al pago.",
  },
  footer: {
    copyright: "© 2026 celticbytes. Todos los derechos reservados.",
    about: "Sobre mí",
    faq: "Preguntas frecuentes",
    contact: "Contacto",
    support: "Apoyo",
  },
  theme: {
    toggleToLight: "Cambiar al tema claro",
    toggleToDark: "Cambiar al tema oscuro",
    change: "Cambiar de tema",
  },
};
