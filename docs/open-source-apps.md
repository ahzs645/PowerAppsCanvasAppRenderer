# Open-source canvas apps, tried in this player

December 2026. 230 packaged apps from eight public repositories, 212 of them different. Each was opened from its package and every screen was visited, 592 in all.

| | Apps |
| --- | --- |
| Open, and nothing the player lacks was reported | 177 |
| Open, and something is missing | 35 |
| Crash, or do not open | 0 |

**What this does not show.** Nothing missing means that no control, function, icon or connector the screens used was reported as missing. It does not mean that an app looks or behaves exactly as in Power Apps: none was compared with the real thing. Every screen was opened, but buttons were pressed in only about ten apps. A package rarely holds its data, so tables from SharePoint or Dataverse have made-up rows. Pictures from other web addresses were blocked.

This is not every open-source canvas app. Not tried: the CoE Starter Kit, Microsoft's Approvals sample, the Teams app templates (published unpacked), and loose `.pa.yaml` samples.

To repeat it: download a repository, start the player, then `npm run try:apps -- <folder>`. Nothing an app asks for leaves the machine.

## By repository

| Repository | Licence | Apps | Nothing missing | Something missing |
| --- | --- | --- | --- | --- |
| [pnp/powerplatform-samples](https://github.com/pnp/powerplatform-samples) | MIT | 80 | 68 | 12 |
| [pnp/powerapps-samples](https://github.com/pnp/powerapps-samples) | MIT | 50 | 39 | 11 |
| [microsoft/powercat-creator-kit](https://github.com/microsoft/powercat-creator-kit) | MIT | 37 | 32 | 5 |
| [microsoft/PowerApps-Tooling](https://github.com/microsoft/PowerApps-Tooling) | MIT | 36 | 31 | 5 |
| [nghiemdoan-msft/CanvasAppHubSuite](https://github.com/nghiemdoan-msft/CanvasAppHubSuite) | MIT | 6 | 5 | 1 |
| [microsoft/PowerApps-Samples](https://github.com/microsoft/PowerApps-Samples) | MIT | 1 | 0 | 1 |
| [microsoft/Dynamics365-Project-Operations-PowerApps](https://github.com/microsoft/Dynamics365-Project-Operations-PowerApps) | MIT | 1 | 1 | 0 |
| [power-tools/DarkThemeTemplate](https://github.com/power-tools/DarkThemeTemplate) | Apache 2.0 | 1 | 1 | 0 |

## What is missing, and where

| App | Missing |
| --- | --- |
| powerplatform-samples: chucknorrisio | connectors or flows: ChuckNorrisIO |
| powerplatform-samples: chat-canvas-application (2 apps) | controls: microphone |
| powerplatform-samples: security-role-management (2 apps) | connectors or flows: PowerAppsforMakers |
| powerplatform-samples: sharepoint-followsites (2 apps) | connectors or flows: Getuserfollowedsites |
| powerplatform-samples: sharepoint-site-assistant (2 apps) | connectors or flows: Office365Groups |
| powerplatform-samples: dynamic-tag-gallery | controls: PowerAppsOneGrid |
| powerplatform-samples: forem (2 apps) | connectors or flows: Forem |
| powerapps-samples: dataverse-admin | connectors or flows: PowerAppsforAdmins, PowerPlatformforAdmins |
| powerapps-samples: PDF-Reader-Creator-Kit | controls: pdfViewer |
| powerapps-samples: company-pulse-creator-kit | connectors or flows: RSS |
| powerapps-samples: instagram-basic-display | connectors or flows: InstagramBasicDisplay |
| powerapps-samples: name-pronunciation-recorder | controls: microphone |
| powerapps-samples: PowerHappening | controls: PowerDragDrop |
| powerapps-samples: rijksmuseum (2 apps) | connectors or flows: Rijksmuseum |
| powerapps-samples: selfservice-groups | connectors or flows: SelfService_GroupManager |
| powerapps-samples: sharepoint-events | connectors or flows: Office365Groups |
| powerapps-samples: multiple-page-pdfs | controls: pdfViewer |
| powercat-creator-kit: cat_creatorkitaireferenceapp | controls: FluentAIAssistant, FluentAIOutputCard, Mermaid; connectors or flows: AI Anomaly, AI Chart, AI Diff Image, AI Emoji, AI Extract Categories, AI Flowchart, AI Generate Headline, AI Generate Suggestions, AI QnA Generator, AI Rating, AI Redact, AI Rewrite, AI Translate |
| powercat-creator-kit: cat_fluentthemedesigner | controls: ThemeDesigner |
| powercat-creator-kit: cat_creatorkitcontrolreferenceapp | controls: PeoplePicker, Picker |
| powercat-creator-kit: cat_peoplepicker | controls: PeoplePicker |
| powercat-creator-kit: cat_tagpicker | controls: Picker |
| PowerApps-Tooling: AnimationControlIdIsGuid | 1 icon |
| PowerApps-Tooling: MyWeather | connectors or flows: MSNWeather |
| PowerApps-Tooling: Marc2PowerPlatformDevOpsAlm | connectors or flows: CustomAzureDevOps, GetEnvironmentSolutions, PowerAppsforMakers |
| PowerApps-Tooling: LocaleBasedApplication | controls: LocalizationAPIControl, PCFPremiumTestControl |
| PowerApps-Tooling: ComponentTest | connectors or flows: BingMaps, CurtainWorld-WP_Internal-BusinessCentral, Office365Outlook; 2 icons |
| CanvasAppHubSuite: nd_contosofeedsapp | connectors or flows: RSS |
| PowerApps-Samples: aib_ipaapplication | controls: pdfViewer |

A connector can be given an answer in `connections.json` under `connectorResponses`; then the app works with it. Controls that are not drawn show a dashed box.

## Apps with nothing missing

**pnp/powerplatform-samples**: a-puzzle-a-day, accessibility-color-contrast-checker, advanced-validations-udf, app-login, apptemplate, badgerfx, bodypart-gallery, calendar-component, cascading-dropdown-component, charts-4-powerapps, circular-timer-component, clock-time-picker-component, collectible-card-binder, color-converter (2), colour-picker (2), contoso-school (2), create-notes-from-canvas (2), creator-kit-template (2), date-range-picker-component, dynamic-forms, dynamic-tag-gallery, editable-subgrid (2), glassmorphism-sandbox, gym-management-app, incident-reporting (2), json-string-generator, leave-request, license-calculator (4), modern-canvas-template, multi-level-menu-component, mvp-content-sharing (3), patch-tuesday, podcast-copilot (2), powerfx-json (2), progress-bars, prompt-library, prompt-wagon, relocation-app (2), responsive-canvas-template (2), security-role-management, sharepoint-mytools (4), sudoku-game, term-buddy, ticket-management, timeline-component, upload-to-sharepoint (2), warehouse-template, weekly-timesheet-sharepoint.

**pnp/powerapps-samples**: containers-examples, covid-vaccine-survey (2), custom-font-samples, EmailTranslate, employee-survey-modern-control (2), expandable-navigation, FileFormatChanger, fluentui-custom-theme, fluentui-for-teams-theme, focus_sessions, HelpDesk-theme, image-slider, InvoiceProcessing (2), Keyword-Tagging, kpi-usecase, Microsoft-Graph-toolkit-people-picker, openai-gpt3-chatbot, power-apps-quality-assurance-assessment, power-wordle-game, progress-bar, random-rolldice, SearchMovies, skills-matrix, status-indicator, student-application-process, Tagbox, teams-team-request-form, TheSvgWorld-SVGexamples, TicTacToe, timer, Timesheet, timesheet-using-dataverse, twitter-connection, US-Map-with-SVG-Images, weather, what3words.

**microsoft/powercat-creator-kit**: cat_autowidthlabel, cat_breadcrumbpage, cat_calendarpage, cat_contextmenupage, cat_creatorkitreferencepage, cat_custompagetemplate, cat_detailslistbasicpage (2), cat_dialogpanel, cat_elevationpage, cat_expandmenu, cat_facepile, cat_facepilepage, cat_fluentuicanvastemplate, cat_fluentuicustompagetemplate, cat_homepage, cat_iconpage, cat_keyboardshortcuts, cat_navpage, cat_pagingreferencesaveselections, cat_pivotpage, cat_powercatcomponentlibrary, cat_progressindicatorpage, cat_resizabletextarea, cat_searchboxpage, cat_shimmerpage, cat_spinbuttonpage, cat_spinnerpage, cat_subwaynavpage, cat_taglist, cr7a3_compdescription, cr7a3_personapage.

**microsoft/PowerApps-Tooling**: AccountPlanReviewerMaster, AlmTestApp-asManyEntitiesAsPossible, AppWithCategoryAndControlPropertyState, AppWithLabel, AssetPackingCollision, autolayouttest, Chess_for_Power_Apps_v1.03, CollidingFilenames, ComboboxDropdown, ComponentDefinitionWithAllowGlobalAccessProperty, ComponentDefinitionWithoutAllowGlobalAccessProperty, ComponentNameCollision, ComponentWithSameParam, ControlInstancesWithDifferentTemplateFields, DuplicateScreen, EmptyLocalDBRefsHashMismatchProperties, EmptyTestCase, GalleryTemplateNullChildren, GalleryTestApp, GroupControlStateEmpty, GroupControlTest, ImageApp_SwitchNames, MultipleDataSourcesWithOneUnused, NoUnusedDataSources, PcfTemplates, SharepointAppWithHostControls, SimpleScopeVariables, TestStepWithInvalidScreen, TestStudio_Test, UnicodeEscapingInTestSteps, WadlConnector.

**nghiemdoan-msft/CanvasAppHubSuite**: nd_contosoapplibrary, nd_contosodocumentmanagementapp, nd_contosoleaverequestapp, nd_contosomainapphub, nd_contosoproductapp.

**microsoft/Dynamics365-Project-Operations-PowerApps**: Time Entry.

**power-tools/DarkThemeTemplate**: the dark theme template.
