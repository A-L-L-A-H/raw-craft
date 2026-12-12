import type { CraftLocale } from '@craft/ts-types';

export interface CraftI18nCatalog {
  common: {
    save: string;
    cancel: string;
    close: string;
    delete: string;
    edit: string;
    create: string;
    refresh: string;
    search: string;
    all: string;
    active: string;
    off: string;
    loading: string;
    empty: string;
    language: string;
    english: string;
    indonesian: string;
  };
  nav: {
    universe: string;
    graph: string;
    atlas: string;
    command: string;
    dispatch: string;
    searchWorld: string;
    profile: string;
    settings: string;
    switchOperator: string;
    signOut: string;
    signIn: string;
  };
  table: {
    addRecord: string;
    columns: string;
    density: string;
    compact: string;
    comfortable: string;
    exportCsv: string;
    exportJson: string;
    deleteSelected: string;
    selectedCount: string;
    rowsPerPage: string;
    actions: string;
    filterPlaceholder: string;
    emptyRecords: string;
    bulkDeleteTitle: string;
    bulkDeleteDesc: string;
  };
  settings: {
    title: string;
    subtitle: string;
    tabAppearance: string;
    tabAudio: string;
    tabWorkspace: string;
    tabRuntime: string;
    colorTheme: string;
    languageSection: string;
    languageDesc: string;
    languageSaved: string;
    focusStillness: string;
    focusStillnessDesc: string;
    monorepoInventory: string;
  };
  observatory: {
    tabGraph: string;
    tabTraces: string;
    tabAgentDx: string;
    refreshGraph: string;
    flushSpans: string;
    totalNodes: string;
    totalEdges: string;
    anomalies: string;
    cycles: string;
    totalSpans: string;
    avgLatency: string;
    p95Latency: string;
    errorSpans: string;
    filterKind: string;
    searchNodePlaceholder: string;
    neighborhoodTitle: string;
    incomingEdges: string;
    outgoingEdges: string;
    noNodeSelected: string;
    noTracesYet: string;
    planeFilter: string;
  };
  overview: {
    dispatchKicker: string;
    heroHeadline: string;
    heroSubtitle: string;
    openUniverse: string;
    dispatchItem: string;
    system: string;
    continentAnalyticsTitle: string;
    continentAnalyticsSubtitle: string;
    workItemsChartLabel: string;
  };
}

export const CRAFT_I18N_CATALOGS: Record<CraftLocale, CraftI18nCatalog> = {
  en: {
    common: {
      save: 'Save',
      cancel: 'Cancel',
      close: 'Close',
      delete: 'Delete',
      edit: 'Edit',
      create: 'Create',
      refresh: 'Refresh',
      search: 'Search',
      all: 'All',
      active: 'Active',
      off: 'Off',
      loading: 'Loading…',
      empty: 'No data available.',
      language: 'Language',
      english: 'English',
      indonesian: 'Bahasa Indonesia',
    },
    nav: {
      universe: 'Universe',
      graph: 'Graph',
      atlas: 'Atlas',
      command: 'Command',
      dispatch: 'Dispatch',
      searchWorld: 'Search World…',
      profile: 'Operator Profile',
      settings: 'Theme, SFX & Settings',
      switchOperator: 'Switch Operator / Auth',
      signOut: 'Sign Out',
      signIn: 'Sign In',
    },
    table: {
      addRecord: 'Add {model}',
      columns: 'Columns',
      density: 'Density',
      compact: 'Compact',
      comfortable: 'Comfortable',
      exportCsv: 'CSV',
      exportJson: 'JSON',
      deleteSelected: 'Delete Selected',
      selectedCount: '{count} selected',
      rowsPerPage: 'Rows',
      actions: 'Actions',
      filterPlaceholder: 'Filter {model}…',
      emptyRecords: 'No {model} recorded yet.',
      bulkDeleteTitle: 'Delete Selected Records',
      bulkDeleteDesc: 'Delete {count} selected records from SQLite? This action cannot be undone.',
    },
    settings: {
      title: 'Workspace Settings',
      subtitle:
        'Customize visual theme, workspace language, tactile sound effects, active World Add-Ons, and inspect polyglot monorepo health.',
      tabAppearance: 'Appearance & Language',
      tabAudio: 'Audio & SFX',
      tabWorkspace: '27-World Add-Ons',
      tabRuntime: 'Monorepo & Runtime',
      colorTheme: 'Color Theme',
      languageSection: 'Workspace Language (@craft/ts-addon-i18n)',
      languageDesc: 'Choose the active interface language persisted per workspace in SQLite.',
      languageSaved: 'Workspace language updated to {locale}.',
      focusStillness: 'Focus & Stillness Motion',
      focusStillnessDesc:
        'Pause ambient map animations (airships, water shimmer, workflow arcs) for zero distraction.',
      monorepoInventory: 'Polyglot Monorepo Hardware Slots',
    },
    observatory: {
      tabGraph: 'Graphypie Knowledge Graph',
      tabTraces: 'OTel Traces & Latency',
      tabAgentDx: 'OTel DX & Coding Agent',
      refreshGraph: 'Re-index Graph',
      flushSpans: 'Flush Browser Spans',
      totalNodes: 'Graph Nodes',
      totalEdges: 'Dependency Edges',
      anomalies: 'Governance Anomalies',
      cycles: 'Cycles Detected',
      totalSpans: 'Captured Spans',
      avgLatency: 'Avg Latency',
      p95Latency: 'P95 Latency',
      errorSpans: 'Error Spans',
      filterKind: 'Filter kind',
      searchNodePlaceholder: 'Search module, model, function, world…',
      neighborhoodTitle: 'Node Neighborhood',
      incomingEdges: 'Incoming Dependents',
      outgoingEdges: 'Outgoing Dependencies',
      noNodeSelected: 'Select any node to inspect incoming dependents, outgoing imports, and metadata.',
      noTracesYet: 'No OpenTelemetry spans recorded yet. Interact with any API route or flush browser spans.',
      planeFilter: 'Plane filter',
    },
    overview: {
      dispatchKicker: 'Broadsheet Dispatch',
      heroHeadline: 'Make Work Move across 27 interconnected worlds.',
      heroSubtitle:
        'Every deal, storefront SKU, engineering sprint, agent run, and cloud cluster lives in one live SQLite operating system—linked spatially across three continents.',
      openUniverse: 'Open Spatial Universe',
      dispatchItem: 'Dispatch Item',
      system: 'System',
      continentAnalyticsTitle: 'Continent Workload & Coverage',
      continentAnalyticsSubtitle: 'Live distribution across enabled worlds and open SQLite items.',
      workItemsChartLabel: 'Open Work Items',
    },
  },
  id: {
    common: {
      save: 'Simpan',
      cancel: 'Batal',
      close: 'Tutup',
      delete: 'Hapus',
      edit: 'Ubah',
      create: 'Buat',
      refresh: 'Muat Ulang',
      search: 'Cari',
      all: 'Semua',
      active: 'Aktif',
      off: 'Nonaktif',
      loading: 'Memuat…',
      empty: 'Belum ada data.',
      language: 'Bahasa',
      english: 'English',
      indonesian: 'Bahasa Indonesia',
    },
    nav: {
      universe: 'Semesta',
      graph: 'Grafik',
      atlas: 'Atlas',
      command: 'Perintah',
      dispatch: 'Ringkasan',
      searchWorld: 'Cari Dunia…',
      profile: 'Profil Operator',
      settings: 'Tema, SFX & Pengaturan',
      switchOperator: 'Ganti Operator / Auth',
      signOut: 'Keluar',
      signIn: 'Masuk',
    },
    table: {
      addRecord: 'Tambah {model}',
      columns: 'Kolom',
      density: 'Kepadatan',
      compact: 'Rapat',
      comfortable: 'Nyaman',
      exportCsv: 'CSV',
      exportJson: 'JSON',
      deleteSelected: 'Hapus Terpilih',
      selectedCount: '{count} dipilih',
      rowsPerPage: 'Baris',
      actions: 'Aksi',
      filterPlaceholder: 'Saring {model}…',
      emptyRecords: 'Belum ada data {model}.',
      bulkDeleteTitle: 'Hapus Data Terpilih',
      bulkDeleteDesc: 'Hapus {count} data terpilih dari SQLite? Tindakan ini tidak bisa dibatalkan.',
    },
    settings: {
      title: 'Pengaturan Workspace',
      subtitle:
        'Atur tema visual, bahasa workspace, efek suara taktil, Add-On Dunia aktif, dan pantau kesehatan monorepo poliglot.',
      tabAppearance: 'Tampilan & Bahasa',
      tabAudio: 'Audio & SFX',
      tabWorkspace: 'Add-On 27 Dunia',
      tabRuntime: 'Monorepo & Runtime',
      colorTheme: 'Tema Warna',
      languageSection: 'Bahasa Workspace (@craft/ts-addon-i18n)',
      languageDesc: 'Pilih bahasa antarmuka aktif yang disimpan per workspace di SQLite.',
      languageSaved: 'Bahasa workspace diubah ke {locale}.',
      focusStillness: 'Mode Fokus & Tenang',
      focusStillnessDesc:
        'Hentikan animasi peta ambien (kapal udara, kilau air, alur kerja) untuk fokus penuh.',
      monorepoInventory: 'Slot Arsitektur Monorepo Poliglot',
    },
    observatory: {
      tabGraph: 'Graf Pengetahuan Graphypie',
      tabTraces: 'Jejak OTel & Latensi',
      tabAgentDx: 'OTel DX & Agen Koding',
      refreshGraph: 'Indeks Ulang Graf',
      flushSpans: 'Kirim Span Browser',
      totalNodes: 'Simpul Graf',
      totalEdges: 'Relasi Ketergantungan',
      anomalies: 'Anomali Tata Kelola',
      cycles: 'Siklus Terdeteksi',
      totalSpans: 'Total Span',
      avgLatency: 'Latensi Rata-rata',
      p95Latency: 'Latensi P95',
      errorSpans: 'Span Error',
      filterKind: 'Jenis simpul',
      searchNodePlaceholder: 'Cari modul, model, fungsi, dunia…',
      neighborhoodTitle: 'Tetangga Simpul',
      incomingEdges: 'Dipakai Oleh (Incoming)',
      outgoingEdges: 'Mengimpor / Memanggil (Outgoing)',
      noNodeSelected: 'Pilih simpul apa saja untuk memeriksa dependensi masuk, keluar, dan metadata.',
      noTracesYet: 'Belum ada span OpenTelemetry terekam. Jalankan permintaan API atau kirim span browser.',
      planeFilter: 'Filter plane',
    },
    overview: {
      dispatchKicker: 'Laporan Utama',
      heroHeadline: 'Gerakkan Pekerjaan di 27 dunia yang saling terhubung.',
      heroSubtitle:
        'Setiap prospek, SKU toko, sprint teknis, eksekusi agen, dan kluster cloud berada dalam satu sistem operasi SQLite terpadu di tiga benua.',
      openUniverse: 'Buka Semesta Spasial',
      dispatchItem: 'Buat Item Baru',
      system: 'Sistem',
      continentAnalyticsTitle: 'Beban Kerja & Cakupan Benua',
      continentAnalyticsSubtitle: 'Distribusi dunia aktif dan item kerja SQLite secara langsung.',
      workItemsChartLabel: 'Item Terbuka',
    },
  },
};
