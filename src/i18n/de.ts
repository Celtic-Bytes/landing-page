import type { Translations } from "./types";

export const de: Translations = {
  meta: {
    title: "celticbytes — Kostenlose Apps und Open-Source-Tools",
    description:
      "Entdecke kostenlose Desktop-Programme wie Meovies und Ducktor sowie Open-Source-Plugins für Opencode.",
    pageDescriptions: {
      about:
        "Stephane, der Programmierer hinter celticbytes, entwickelt freie und Open-Source-Software und gibt sie für alle weiter.",
      contact:
        "Kontaktiere Stephane, den Schöpfer von celticbytes, über sein öffentliches LinkedIn-Profil.",
      faq: "Antworten über celticbytes: Privatsphäre und Datenerhebung, warum einige Apps Werbung enthalten und wo Meovies deine Daten speichert.",
      meovies:
        "Meovies organisiert deine Film- und Serienbibliothek auf deinem eigenen Rechner. Kostenlose Desktop-Software, noch in Entwicklung.",
      ducktor:
        "Ducktor übersetzt und prüft die Rechtschreibung mit lokaler KI. Kostenlos und Open Source; funktioniert offline, sobald ein Modell heruntergeladen ist.",
      openaiUse:
        "OpenAI Use ist ein kostenloses Open-Source-Plugin für Opencode mit 30-Tage-Nutzungszusammenfassung und optionaler Anzeige der ChatGPT-Quota.",
      systemResources:
        "System Resources ist ein kostenloses Open-Source-Plugin für Opencode, das live CPU-, RAM-, Swap- und GPU-Werte im Terminal anzeigt.",
    },
  },
  nav: {
    home: "celticbytes Startseite",
    main: "Hauptnavigation",
    language: "Sprache",
    software: "Software",
    meovies: "Meovies",
    ducktor: "Ducktor",
  },
  skip: {
    target: "Zum Hauptinhalt springen",
  },
  hero: {
    title: "Kostenlose Software für die Welt.",
    lead: "Wir entwerfen und entwickeln kostenlose Anwendungen mit allen Funktionen freigeschaltet, damit die Welt sie genießen kann.",
  },
  products: {
    adsTitle: "Kostenlos mit Werbung",
    ossTitle: "Kostenlos, Open Source und werbefrei",
    free: "Kostenlos",
    withAds: "Mit Werbung",
    openSource: "Open Source",
    forDevelopers: "Für Entwickler",
    seeDetails: "Details ansehen",
    noScreenshot: "Screenshot folgt",
    dotsAria: "Ein Produkt anzeigen",
    pauseLabel: "Automatisches Scrollen pausieren",
    meovies: {
      tagline:
        "Organisiere deine Film- und Serienbibliothek — alles bleibt auf deinem Rechner.",
    },
    ducktor: {
      tagline:
        "Offline-Übersetzer und Rechtschreibkorrektor mit lokaler KI. Deine Worte verlassen deinen Computer nie.",
    },
    openaiUse: {
      tagline:
        "Opencode-Plugin, das den Verbrauch deines OpenAI (ChatGPT)-Abos in Echtzeit anzeigt.",
    },
    systemResources: {
      tagline:
        "Opencode-Plugin, das live CPU-, RAM-, Swap- und GPU-Werte im Terminal anzeigt.",
    },
  },
  meovies: {
    title: "Meovies",
    description: {
      lead: "Meovies ist ",
      free: "kostenlose",
      mid: " Desktop-Software für Windows, Linux und Mac, die deine Film- und Serienbibliothek verwaltet. Sie sucht im Internet nach den Metadaten deiner Titel und organisiert anschließend deine Bibliothek neu. ",
      noTelemetry: "Es gibt keine Telemetrie",
      tail: ": Deine Bibliothek und ihre Daten bleiben auf deinem eigenen Rechner.",
    },
    warning:
      "In Entwicklung — Meovies ist noch nicht für die öffentliche Nutzung bereit.",
    status:
      "Meovies befindet sich noch im Aufbau. Wenn es fertig ist, stehen unten Versionen für Windows, Linux und macOS zum Download bereit.",
    downloadTitle: "Herunterladen",
    unavailable: "Noch nicht verfügbar",
    unavailableText:
      "Meovies ist noch in Entwicklung. Die Download-Links für Windows, Linux und macOS erscheinen hier, sobald die erste Version veröffentlicht ist.",
    features: [
      {
        title: "Deine Bibliothek, organisiert",
        text: "Meovies scannt die Filme und Serien auf deinem Computer und benennt und organisiert deine Dateien in einer einheitlichen Struktur.",
      },
      {
        title: "Metadaten aus dem Internet",
        text: "Es sucht bei Online-Anbietern nach Postern, Beschreibungen und Details deiner Titel, damit jeder Eintrag deiner Bibliothek vollständig ist.",
      },
      {
        title: "Filme und Serien",
        text: "Verwalte beides in einer einzigen Bibliothek, bis auf die Ebene von Staffel und Episode.",
      },
      {
        title: "Lokal und privat",
        text: "Deine Bibliothek und ihre Daten bleiben auf deinem eigenen Rechner. Das Internet wird nur genutzt, um Metadaten und Bilder deiner Titel abzurufen.",
      },
    ],
  },
  ducktor: {
    title: "Ducktor",
    description: {
      intro:
        "Ducktor ist ein plattformübergreifendes Desktop-Programm zum Übersetzen zwischen mehreren Sprachen und zur Rechtschreibprüfung.",
      freeLead: "Diese Anwendung ist ",
      free: "kostenlos",
      joinerFree: " und ",
      openSource: "quelleffen",
      mid: ". Beim ersten Mal musst du nach der Installation das KI-Modell deiner Wahl (oder mehrere) herunterladen. Danach funktioniert sie vollständig ",
      offline: "offline",
      tail: " (ohne Internetverbindung).",
      featuresLead: "Außerdem bietet sie weitere Funktionen, zum Beispiel:",
      examples: [
        "Du kannst ihr Text diktieren und sie schreibt ihn automatisch.",
        "Wenn du möchtest, kannst du den übersetzten Text in der gewählten Sprache anhören.",
      ],
      closing:
        "Mit der Zeit werden wir diese Anwendung weiter verbessern und neue Funktionen hinzufügen.",
    },
    screenshots: [
      "Ducktor übersetzt einen englischen Text ins Spanische.",
      "Ducktor prüft die Rechtschreibung eines englischen Texts, mit den Fehlern und ihren Vorschlägen.",
    ],
    screenshotDisclaimer:
      "Die Screenshots können durch die laufende Entwicklung etwas veraltet sein.",
    features: [
      {
        title: "100 % offline",
        text: "Eine Internetverbindung wird nur beim ersten Mal benötigt, um die Modelle herunterzuladen. Danach funktioniert Ducktor ganz ohne Netz.",
      },
      {
        title: "Privatsphäre zuerst",
        text: "Keine Konten, keine Telemetrie, kein Verlauf. Dein Text und deine Stimme verlassen deinen Computer nie.",
      },
      {
        title: "Übersetzung mit lokaler KI",
        text: "Tippe oder diktiere deinen Text und übersetze ihn mit lokalen KI-Modellen. Deine Sprache wird lokal transkribiert, und du kannst dir das Ergebnis von einer lokalen Stimme vorlesen lassen.",
      },
      {
        title: "Offline-Rechtschreibprüfung",
        text: "Prüfe die Rechtschreibung deiner Texte auf Englisch, Spanisch, Französisch, Deutsch und Italienisch mit lokalen Wörterbüchern. Falsch geschriebene Wörter werden unterstrichen, mit Vorschlägen, die du mit einem Klick anwenden kannst.",
      },
    ],
    status:
      "Ducktor befindet sich im Alpha-Stadium: Es wurde unter Linux getestet. Windows- und macOS-Versionen sind verfügbar, aber noch nicht vollständig getestet.",
    notices: {
      models: {
        title: "Übersetzungsmodelle",
        text: "Die Qualität der Übersetzungen hängt von den Modellen ab, die du herunterlädst. Im Laufe der Zeit werden die Optionen aktualisiert, um leistungsfähigere und präzisere Modelle anzubieten.",
      },
      alpha: {
        title: "Alpha-Version",
      },
    },
    downloadTitle: "Herunterladen",
    platforms: [
      {
        name: "Linux",
        packages: [
          { label: "deb", ariaLabel: "deb für Linux herunterladen" },
          { label: "rpm", ariaLabel: "rpm für Linux herunterladen" },
          { label: "tar.xz", ariaLabel: "tar.xz für Linux herunterladen" },
          {
            label: "AppImage (portabel)",
            ariaLabel: "AppImage (portabel) für Linux herunterladen",
          },
          {
            label: "flatpak",
            ariaLabel: "flatpak für Linux herunterladen",
          },
        ],
      },
      {
        name: "Windows",
        packages: [
          {
            label: "zip (portabel)",
            ariaLabel: "zip (portabel) für Windows herunterladen",
          },
        ],
      },
      {
        name: "macOS",
        packages: [
          { label: "dmg", ariaLabel: "dmg für macOS herunterladen" },
          { label: "pkg", ariaLabel: "pkg für macOS herunterladen" },
          {
            label: "zip (portabel)",
            ariaLabel: "zip (portabel) für macOS herunterladen",
          },
        ],
      },
    ],
    source: "Quellcode ansehen",
  },
  pluginLinks: {
    opencode: "Opencode",
    project: "Das komplette Projekt auf GitHub ansehen",
  },
  openaiUse: {
    title: "OpenAI Use (Opencode plugin)",
    description: {
      intro: {
        name: "OpenAI Use",
        beforeOpencode: " ist ein Plugin für ",
        afterOpencode:
          ", das den Verbrauch deines OpenAI-Abos (ChatGPT) in Echtzeit anzeigt.",
      },
      license: {
        lead: "Das Plugin ist ",
        free: "kostenlos",
        joiner: " und ",
        openSource: "Open-Source",
        rest: ".",
      },
      modesLead: "Es gibt drei Möglichkeiten, die Daten anzuzeigen:",
      modes: {
        fullscreen:
          "Vollbild: zeigt deine Daten mit einem Fortschrittsbalken im Seitenleisten-Panel.",
        condensed:
          "Reduziert: Wenn das Seitenleisten-Panel nicht sichtbar ist, kannst du die Daten über dem Feld sehen, in dem du deine Prompts eingibst. Dargestellt wird die Quota mit dem niedrigsten verbleibenden Prozentsatz, ob die Fünfstunden-Quota, die Wochen-Quota oder eine andere verfügbare.",
        command: {
          before: "Mit dem Befehl ",
          after:
            ": öffnet ein Modal-Fenster mit den Details deiner OpenAI-Quota und einer Zusammenfassung der letzten 30 Tage der von Opencode erfassten Nutzung.",
        },
      },
    },
    notices: {
      compatibility: {
        title: "Kompatibilität",
        text: "Erfordert Opencode 2.2.3 oder neuer. Ältere Versionen werden nicht unterstützt.",
      },
      alpha: {
        title: "Alpha-Version",
        text: "Diese Software befindet sich in der Alpha-Phase und kann Fehler enthalten. Das Plugin sendet keine Anfragen an Modelle und verbraucht keine Token: Um die Quota anzuzeigen, fragt es einen OpenAI-Endpoint ab.",
      },
    },
    screenshots: [
      "Das Plugin in der Sitzungs-Seitenleiste von Opencode.",
      "Das Plugin in einem kondensierten Fenster, das die restriktivsten Daten zeigt.",
      "Der Befehl /openai-use öffnet die Quota-Details und die 30-Tage-Nutzungszusammenfassung.",
    ],
    sidebarNote:
      "Die Seitenleiste zeigt den Verbrauch deines ChatGPT-Abos und die Reset-Zeiten. Klicke auf die Überschrift, um das Quota-Panel einzuklappen oder auszuklappen. Die Anzeigesprache ist konfigurierbar, wird automatisch erkannt und fällt bei nicht unterstützten Sprachen auf Englisch zurück.",
    screenshotDisclaimer:
      "Die Screenshots können durch die laufende Entwicklung etwas veraltet sein.",
    features: [
      {
        title: "Quota in deiner Seitenleiste",
        text: "Die Nutzung deines ChatGPT-Abos und die Reset-Zeiten erscheinen in der Sitzungs-Seitenleiste oder als kompakte Zeile über dem Composer, wenn die Seitenleiste ausgeblendet ist.",
      },
      {
        title: "Opt-in-Quota",
        text: "Die Quota-Lesung ist standardmäßig deaktiviert. Aktiviere die Option codexQuota und melde dich mit einem kompatiblen ChatGPT-Account an, um deine verbleibende Quota zu sehen; ohne sie zeigt /openai-use weiterhin die erfasste Nutzungszusammenfassung.",
      },
      {
        title: "30-Tage-Nutzungszusammenfassung",
        text: "/openai-use öffnet die Quota-Details plus eine 30-Tage-Zusammenfassung der vom verbundenen Opencode-Server erfassten OpenAI-Token und geschätzten Kosten. Diese Schätzungen sind getrennt von der ChatGPT-Quota und der Abrechnung.",
      },
      {
        title: "Privatsphäre zuerst",
        text: "Keine Telemetrie, keine an ein Modell gesendeten Prompts und keine gelesenen Dateien oder Datenbanken. Die Sitzungsstatistiken des Servers werden nur abgerufen, wenn du die Details öffnest, und das Quota-Panel sendet eine einzige Anfrage mit deinem gespeicherten ChatGPT-Login.",
      },
    ],
    installTitle: "Installieren",
    installLead:
      "Das Plugin wird nicht auf npm veröffentlicht und hat keinen Build-Schritt: Opencode lädt den TypeScript-Quellcode direkt. Die empfohlene Installation ist das Git-Paket:",
  },
  systemResources: {
    title: "System Resources (Opencode Plugin)",
    description: {
      intro: {
        name: "System Resources",
        beforeOpencode: " ist ein Plugin für ",
        afterOpencode:
          ", das live CPU-, RAM-, Swap- und GPU-Werte in der Terminal-Oberfläche anzeigt. Es ist äußerst nützlich, wenn du lokale Modelle ausführst und in Echtzeit sehen musst, welche Ressourcen sie verbrauchen, ohne Opencode zu verlassen.",
      },
      license: {
        lead: "Das Plugin ist ",
        free: "kostenlos",
        joiner: " und ",
        openSource: "Open-Source",
        rest: ".",
      },
      displayLead: "Es gibt zwei Möglichkeiten, die Daten anzuzeigen:",
      displays: {
        sidebar:
          "Seitenleisten-Panel: In einem breiten Terminal erscheinen die Werte in der Sitzungs-Seitenleiste als farbcodierte Balken mit Prozentwerten.",
        condensed:
          "Kompaktzeile: In einem schmalen Terminal erscheint eine Einzeil-Zusammenfassung mit denselben farbcodierten Prozentwerten über dem Feld, in dem du deine Prompts eingibst.",
      },
    },
    notices: {
      compatibility: {
        title: "Kompatibilität",
        text: "Funktioniert nur im Terminal: Es wird innerhalb der Terminal-Oberfläche von Opencode gerendert; die Desktop-Oberfläche und Web-Clients werden nicht unterstützt. Getestet mit Opencode 2.4.3 und 2.4.4.",
      },
      alpha: {
        title: "Alpha-Version",
        text: "Diese Software befindet sich in der Alpha-Phase und kann Fehler enthalten.",
      },
      bugs: {
        title: "Fehlerberichte",
        text: "Aufgrund der enormen Vielfalt an Hardware und Betriebssystemen kann es zu Fehlern kommen. Wenn du einen findest, kannst du auf GitHub ein Issue oder einen Pull Request öffnen.",
      },
    },
    screenshots: [
      "Das Seitenleisten-Panel in einem breiten Terminal: CPU-Modellname, RAM- und Swap-Beträge, GPU-Name und farbcodierte Balken mit Prozentwerten.",
      "Die kompakte Einzeil-Zusammenfassung über dem Composer in einem schmalen Terminal, mit farbcodierten Prozentwerten.",
    ],
    features: [
      {
        title: "Nur echte Messwerte",
        text: "Das Plugin zeigt nur Werte, die es tatsächlich vom Betriebssystem gemessen hat. Wenn eine Plattform einen Wert nicht meldet — zum Beispiel Swap auf manchen Systemen —, fehlt dieser einfach: keine Platzhalter und keine erfundenen Zahlen.",
      },
      {
        title: "Liest die Maschine, auf der Opencode läuft",
        text: "Der Sampler läuft im lokalen Opencode-Prozess. Bei einem entfernten Opencode-Server gehören die Messwerte dem lokalen Rechner, auf dem Opencode läuft, nicht dem Remote-Host; das Plugin fragt den Server niemals nach Systemwerten.",
      },
      {
        title: "Automatische Anzeigesprache",
        text: "Das Plugin erkennt die Spracheinstellung und zeigt Englisch, Spanisch oder Französisch; eine explizite Option kann die Erkennung überschreiben. Die Beschriftungen CPU, RAM, SWAP und GPU sowie die Einheit GiB bleiben in jeder Sprache unverändert.",
      },
      {
        title: "Privatsphäre zuerst",
        text: "Es werden nur lokale Systemzähler gelesen: keine Netzwerkanfragen, keine Telemetrie, keine Prompts und keine Modellaufrufe. Das Plugin schreibt nichts, speichert nichts und benötigt keine erhöhten Rechte.",
      },
    ],
    installTitle: "Installieren",
    installLead:
      "Das Plugin wird nicht auf npm veröffentlicht und hat keinen Build-Schritt: Opencode lädt den TypeScript-Quellcode direkt und transpiliert ihn zur Laufzeit. Die empfohlene Installation ist das Git-Paket mit Versions-Tag:",
    reloadNote: {
      before: "Starte nach der Installation Opencode oder führe ",
      after: " aus, wenn Opencode bereits läuft.",
    },
  },
  faq: {
    title: "Häufig gestellte Fragen",
    toc: "Fragenübersicht",
    backToIndex: "Zurück zur Fragenübersicht",
    groups: [
      {
        id: "general",
        title: "Allgemein",
        items: [
          {
            question: "Sammelt oder verwendet ihr meine Daten?",
            answer:
              "Wir sammeln und verkaufen keine personenbezogenen Daten. Auf dieser Website speichern wir nur deine Einstellungen für Sprache und Erscheinungsbild auf deinem eigenen Gerät.",
          },
          {
            question: "Warum enthalten einige unserer Apps Werbung?",
            answer:
              "Einige unserer Anwendungen sind kostenlos, und die Werbung hilft, die Kosten für Entwicklung und Wartung zu decken, damit die kostenlose Version kostenlos bleibt.",
          },
        ],
      },
      {
        id: "meovies",
        title: "Meovies",
        items: [
          {
            question: "Wo werden meine Daten gespeichert?",
            // TODO: add the macOS data location once known.
            answer:
              "Meovies speichert seine Daten im UserData-Ordner deines Systems (Windows) oder in ~/.config/meovies/ (Linux). Wenn du die Anwendung manuell deinstallierst, sind die dort verbleibenden Dateien die Überreste, die du für eine vollständige Bereinigung löschen kannst.",
          },
        ],
      },
    ],
  },
  about: {
    portraitAlt: "Porträt von Stephane",
    intro: {
      beforeBrand: "Ich heiße Stephane und ich bin der Schöpfer von ",
      afterBrand:
        ". Ich bin Programmierer und lebe derzeit in Spanien. Ich liebe Videospiele, Tiere (insbesondere Hunde, da ich beinahe sicher bin, dass die Katzen gekommen sind, um den Planeten zu beherrschen) und Horrorserien.",
    },
    paragraphs: [
      "Hallo zusammen!",
      "Ich liebe es zu programmieren und verbringe die meiste Zeit damit, freie und kostenlose Software zu entwickeln. Durch die Fortschritte der künstlichen Intelligenz haben Programmierer ihre Produktivität verdoppelt. In meinem Fall hat mir das mehr Zeit und Kapazität gegeben, einige Werkzeuge zu erstellen, die ich hoffe, dass euch gefallen. Mit der Zeit hoffe ich, dass das Angebot im Katalog weiter wächst.",
      "Ich liebe freie und kostenlose Software und glaube, dass sie die Zukunft ist. Meine Idee mit dieser Seite ist es nicht, reich zu werden, sondern Menschen kostenlose Software anzubieten.",
      "Die gesamte Software, die ihr auf dieser Seite findet, ist kostenlos, ohne bösartigen Code, ohne Telemetrie und ohne Einschränkungen. Ich würde zwar gerne, dass alles Open Source wäre, aber die Entwicklung und der Unterhalt all dieser Software erfordern viel Zeit und Geld (Server, Abonnements usw.). Deshalb könnte ein bestimmtes Programm Werbung enthalten, um die Kosten mit zu decken, auch wenn das derzeit nicht der Fall ist und ich die gesamte Infrastruktur mit meinem eigenen Geld betreibe. Ich mache es gerne, denn es gefällt mir zu wissen, dass etwas, das ich geschaffen habe, jemandem nützlich war. Wenn ihr also ein Programm von dieser Seite benutzt, das Werbung enthält, macht euch keine Sorgen: Es bleibt kostenlos, und ich werde eure Daten nicht erheben. Das Einzige, was vorkommen könnte, ist die Datenerhebung durch Google oder ein anderes Werbeunternehmen. Persönlich habe ich kein Interesse an euren privaten Daten noch an euren geheimen erotischen Fotos.",
      "Ich sende euch eine große Umarmung und hoffe, dass ihr so viel Freude an meinen Produkten habt wie ich daran, sie zu schaffen.",
    ],
    contactPrompt: "Um mich zu kontaktieren, geht zur Kontaktseite.",
  },
  contact: {
    lead: "Wir arbeiten daran, diese Seite umzusetzen.",
    linkedIn: "Findet mich auf LinkedIn",
    opensInNewTab: "Öffnet in einem neuen Tab",
  },
  footer: {
    copyright: "© 2026 celticbytes. Alle Rechte vorbehalten.",
    about: "Über mich",
    faq: "FAQ",
    contact: "Kontakt",
  },
  theme: {
    toggleToLight: "Zum hellen Modus wechseln",
    toggleToDark: "Zum dunklen Modus wechseln",
  },
};
