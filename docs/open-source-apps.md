# Open-source canvas apps, tried in this player

December 2026. 344 different apps from eleven public repositories: 212 found in packages in the first round, then 132 from Microsoft's CoE Starter Kit, Business Approvals Kit and Teams app templates. Each was opened, every screen was visited (1,008 in all), and up to twelve things were pressed on each screen (4,707 presses).

| | Apps |
| --- | --- |
| Open, and nothing the player lacks was reported | 344 |
| Open, and something is missing | 0 |
| Crash, or do not open | 0 |

**What this does not show.** Nothing missing means that no control, function, icon or connector the screens used was reported as missing, before or after pressing. Some of them are stand-ins, listed below. It does not mean that an app looks or behaves exactly as in Power Apps: none was compared with the real thing. The presses were whatever could be pressed on each screen, not a person's way through a task, and they stop after 45 seconds an app. Several of the CoE Starter Kit's packages are command libraries or one-page parts of a model-driven app, and a few of their screens are empty in the source.

**What is made up.** A package rarely holds its data, so tables from SharePoint or Dataverse have made-up rows. 131 of the 344 apps also call connectors, flows or AI models. The player reads from the package what each of those returns and answers with made-up rows of that shape, and says so on the screen. Pictures from other web addresses were blocked, and nothing an app asks for leaves the machine.

This is not every open-source canvas app. Not tried: loose `.pa.yaml` samples, and repositories that a search did not turn up.

To repeat it: download a repository, start the player, then `npm run try:apps -- <folder> --press`. Leave out `--press` to visit the screens only.

## By repository

| Repository | Licence | Apps | Nothing missing | Something missing |
| --- | --- | --- | --- | --- |
| [microsoft/coe-starter-kit](https://github.com/microsoft/coe-starter-kit) | MIT | 112 | 112 | 0 |
| [pnp/powerplatform-samples](https://github.com/pnp/powerplatform-samples) | MIT | 80 | 80 | 0 |
| [pnp/powerapps-samples](https://github.com/pnp/powerapps-samples) | MIT | 50 | 50 | 0 |
| [microsoft/powercat-creator-kit](https://github.com/microsoft/powercat-creator-kit) | MIT | 37 | 37 | 0 |
| [microsoft/PowerApps-Tooling](https://github.com/microsoft/PowerApps-Tooling) | MIT | 36 | 36 | 0 |
| [microsoft/teams-powerapps-app-templates](https://github.com/microsoft/teams-powerapps-app-templates) | MIT | 15 | 15 | 0 |
| [nghiemdoan-msft/CanvasAppHubSuite](https://github.com/nghiemdoan-msft/CanvasAppHubSuite) | MIT | 6 | 6 | 0 |
| [microsoft/powercat-business-approvals-kit](https://github.com/microsoft/powercat-business-approvals-kit) | MIT | 5 | 5 | 0 |
| [microsoft/PowerApps-Samples](https://github.com/microsoft/PowerApps-Samples) | MIT | 1 | 1 | 0 |
| [microsoft/Dynamics365-Project-Operations-PowerApps](https://github.com/microsoft/Dynamics365-Project-Operations-PowerApps) | MIT | 1 | 1 | 0 |
| [power-tools/DarkThemeTemplate](https://github.com/power-tools/DarkThemeTemplate) | Apache 2.0 | 1 | 1 | 0 |

## What stands in for something the player cannot have

Sixteen of the apps used to lack something. This is what they get now:

| App | What it needed | What the player does |
| --- | --- | --- |
| powerapps-samples: PowerHappening; powercat-creator-kit: cat_creatorkitaireferenceapp, cat_fluentthemedesigner; PowerApps-Tooling: LocaleBasedApplication; powercat-business-approvals-kit: cat_processdesigner | Custom code components | Runs the component's own code from the package, in a sealed frame |
| powerplatform-samples: dynamic-tag-gallery | The grid that comes with Power Apps (PowerAppsOneGrid) | Draws a grid of its own with the same rows and columns |
| CanvasAppHubSuite: nd_contosoproductapp | View in 3D, View in mixed reality | Draws the 3D model, which can be turned. The mixed reality button opens the model on a plain background and says that a phone would show it in the room |
| powerplatform-samples: relocation-app (2) | A chatbot and an object detector | Draws both. The chat says that no bot is connected. In the detector, whoever tries the app types what the model would find |
| coe-starter-kit: admin_videohubnew; teams-powerapps-app-templates: msft_profile | A Microsoft Stream video | Shows a link to it. Nothing is played |
| coe-starter-kit: admin_coethemegallery, cat_apptemplatetablet | A component that loads a font | Leaves it out. Text is in the computer's own font |
| powerplatform-samples: podcast-copilot (2); coe-starter-kit: admin_admincommandcenter | A connector and a flow the package does not describe | Works out from the formulas which columns the app reads, and answers with made-up rows that have them |

**Code components run sealed.** The code comes from a stranger's package, so it gets a frame that can only run scripts: no network, no storage, no other frames, and no access to the player's page. It is given its own input values and can hand back its outputs, nothing else. A component that needs a web service therefore opens and stays empty. React 16 and Fluent UI 8, which Power Apps gives to components, are in `public/code-components`.

A connector or flow can be given a real answer in `connections.json` under `connectorResponses`; then the app works with that.

## The apps

**pnp/powerplatform-samples**: chucknorrisio, chat-canvas-application (2), security-role-management (2 more), sharepoint-followsites (2), sharepoint-site-assistant (2), forem (2), a-puzzle-a-day, accessibility-color-contrast-checker, advanced-validations-udf, app-login, apptemplate, badgerfx, bodypart-gallery, calendar-component, cascading-dropdown-component, charts-4-powerapps, circular-timer-component, clock-time-picker-component, collectible-card-binder, color-converter (2), colour-picker (2), contoso-school (2), create-notes-from-canvas (2), creator-kit-template (2), date-range-picker-component, dynamic-forms, dynamic-tag-gallery, editable-subgrid (2), glassmorphism-sandbox, gym-management-app, incident-reporting (2), json-string-generator, leave-request, license-calculator (4), modern-canvas-template, multi-level-menu-component, mvp-content-sharing (3), patch-tuesday, powerfx-json (2), progress-bars, prompt-library, prompt-wagon, responsive-canvas-template (2), security-role-management, sharepoint-mytools (4), sudoku-game, term-buddy, ticket-management, timeline-component, upload-to-sharepoint (2), warehouse-template, weekly-timesheet-sharepoint, podcast-copilot (2), relocation-app (2), dynamic-tag-gallery (second app).

**pnp/powerapps-samples**: dataverse-admin, PDF-Reader-Creator-Kit, company-pulse-creator-kit, instagram-basic-display, name-pronunciation-recorder, rijksmuseum (2), selfservice-groups, sharepoint-events, multiple-page-pdfs, containers-examples, covid-vaccine-survey (2), custom-font-samples, EmailTranslate, employee-survey-modern-control (2), expandable-navigation, FileFormatChanger, fluentui-custom-theme, fluentui-for-teams-theme, focus_sessions, HelpDesk-theme, image-slider, InvoiceProcessing (2), Keyword-Tagging, kpi-usecase, Microsoft-Graph-toolkit-people-picker, openai-gpt3-chatbot, power-apps-quality-assurance-assessment, power-wordle-game, progress-bar, random-rolldice, SearchMovies, skills-matrix, status-indicator, student-application-process, Tagbox, teams-team-request-form, TheSvgWorld-SVGexamples, TicTacToe, timer, Timesheet, timesheet-using-dataverse, twitter-connection, US-Map-with-SVG-Images, weather, what3words, PowerHappening.

**microsoft/powercat-creator-kit**: cat_creatorkitcontrolreferenceapp, cat_peoplepicker, cat_tagpicker, cat_autowidthlabel, cat_breadcrumbpage, cat_calendarpage, cat_contextmenupage, cat_creatorkitreferencepage, cat_custompagetemplate, cat_detailslistbasicpage (2), cat_dialogpanel, cat_elevationpage, cat_expandmenu, cat_facepile, cat_facepilepage, cat_fluentuicanvastemplate, cat_fluentuicustompagetemplate, cat_homepage, cat_iconpage, cat_keyboardshortcuts, cat_navpage, cat_pagingreferencesaveselections, cat_pivotpage, cat_powercatcomponentlibrary, cat_progressindicatorpage, cat_resizabletextarea, cat_searchboxpage, cat_shimmerpage, cat_spinbuttonpage, cat_spinnerpage, cat_subwaynavpage, cat_taglist, cr7a3_compdescription, cr7a3_personapage, cat_creatorkitaireferenceapp, cat_fluentthemedesigner.

**microsoft/PowerApps-Tooling**: AnimationControlIdIsGuid, MyWeather, Marc2PowerPlatformDevOpsAlm, ComponentTest, AccountPlanReviewerMaster, AlmTestApp-asManyEntitiesAsPossible, AppWithCategoryAndControlPropertyState, AppWithLabel, AssetPackingCollision, autolayouttest, Chess_for_Power_Apps_v1.03, CollidingFilenames, ComboboxDropdown, ComponentDefinitionWithAllowGlobalAccessProperty, ComponentDefinitionWithoutAllowGlobalAccessProperty, ComponentNameCollision, ComponentWithSameParam, ControlInstancesWithDifferentTemplateFields, DuplicateScreen, EmptyLocalDBRefsHashMismatchProperties, EmptyTestCase, GalleryTemplateNullChildren, GalleryTestApp, GroupControlStateEmpty, GroupControlTest, ImageApp_SwitchNames, MultipleDataSourcesWithOneUnused, NoUnusedDataSources, PcfTemplates, SharepointAppWithHostControls, SimpleScopeVariables, TestStepWithInvalidScreen, TestStudio_Test, UnicodeEscapingInTestSteps, WadlConnector, LocaleBasedApplication.

**nghiemdoan-msft/CanvasAppHubSuite**: nd_contosoapplibrary, nd_contosodocumentmanagementapp, nd_contosoleaverequestapp, nd_contosomainapphub, nd_contosofeedsapp, nd_contosoproductapp.

**microsoft/Dynamics365-Project-Operations-PowerApps**: Time Entry.

**power-tools/DarkThemeTemplate**: the dark theme template.

**microsoft/PowerApps-Samples**: aib_ipaapplication.

**microsoft/coe-starter-kit**: admin_adminaccessthisapp, admin_adminaccessthisapp (unpacked), admin_adminaccessthisflow, admin_adminaccessthisflow (unpacked), admin_appandflowarchiveandcleanupview, admin_appcatalog (unpacked), admin_appcatalogpage, admin_apppermissions, admin_auditlogsetupwizardpage, admin_bvasetupwizardpage, admin_cleanupfororphanedobjectssetupwizardcop49052, admin_cleanupoldobjectsapp, admin_coeadmincommandcenterdefaultcommandlibr77468, admin_coethemeeditor (unpacked), admin_commandcenterappspage, admin_commandcenterblogpage, admin_commandcentercoedataflowspage, admin_commandcentercoeflowspage, admin_commandcentercoesupportpage, admin_commandcenterenvironmentvariablespage, admin_commandcenterlearnpage, admin_commandcentermakerapps, admin_commandcentermessagecenterpage, admin_commandcenterreleasenotespage, admin_compliancesetupwizardpage, admin_datapolicyimpactmakerpage, admin_datapolicyrequestadminpage, admin_datapolicyreviewmakerpage, admin_deleteflowobject, admin_developercompliancecenterapppage, admin_developercompliancecenterbotspage, admin_developercompliancecentercustomconnecto20126, admin_developercompliancecenterdesktopflowspa15164, admin_developercompliancecenterenvironmentspa57235, admin_developercompliancecenterflowspage, admin_developercompliancecentermdapage, admin_developercompliancecentersolutionspage, admin_dlpeditorv2 (unpacked), admin_dlpimpactanalysis, admin_dlpimpactemailmakers, admin_emailappusers, admin_emailconfiguration, admin_emailflowusers, admin_environmentrequestadminpage, admin_environmentrequestmakerpage, admin_environmentrequestpolicypage, admin_environmentrequestsettingspage, admin_environmentrequestsetupwizardpage, admin_inactivityprocesssetupwizardpage, admin_initialsetuppage, admin_innovationbacklogadminapp, admin_innovationbacklogredesign, admin_makerassessmentpage, admin_makerassessmentsetupwizardpage, admin_makercommandcenter (unpacked), admin_manageflowpermissions, admin_managepermissions, admin_managepermissionsapp, admin_managepermissionsconfiguresecurityroles92377, admin_managepermissionsconnectioncleanup, admin_managepermissionsdefaultcommandlibrary, admin_managepermissionsenvironmentsecurityrol97845, admin_managepermissionsflowconnectioncleanup, admin_managepermissionsnonaccountconnectioncl37880, admin_morefeatures, admin_othercoresetupwizardpage, admin_policyrequestmakerpage, admin_powerplatformadminview (unpacked), admin_powerplatformadminviewdefaultcommandlib45978, admin_ppadminviewaibuilderusers, admin_ppadminviewbpfusers, admin_ppadminviewdeleteobjectapp, admin_ppadminviewemailbotusers, admin_ppadminviewemailchatbotusers, admin_ppadminviewemailcustomconnectorusers, admin_ppadminviewemailenvironmentusers, admin_ppadminviewemailmakers, admin_ppadminviewemailpowerpagesusers, admin_ppadminviewquarantineapp, admin_ppadminviewsolutionsusers, admin_ppadminviewstartflow, admin_ppadminviewstopflow, admin_ppadminviewunquarantineapp, admin_pulsefeedbacksetupwizardpage, admin_setapppermissions (unpacked), admin_setflowpermissions (unpacked), admin_teamsenvironmentgovernancesetupwizardpa73757, admin_templatecatalogpage, admin_templatecatalogwizardpage, admin_traininginadaysetupwizardpage, admin_trainingregistrationcreateteamspage, admin_trainingregistrationemailattendeespage, admin_trainingregistrationmyregisteredeventsp06759, admin_trainingregistrationupcomingeventspage, admin_videohubadmindefaultcommandlibrary, admin_videohubsetupwizardpage, cat_apptemplatephone (unpacked), cat_azuredevopsprojects, cat_devopskitsamplecanvasapp, cat_powerappsgithubalm (unpacked), cat_poweropsadmin (unpacked), cat_poweropsdevopsedition, cat_sharedcomponentlibrary (unpacked), coe_environmentcreationrequest (unpacked), coe_environmentrequestappadmin (unpacked), cr5cd_storycapturev2, crfce_deploymentprofilesdefaultcommandlibrary86027, crfce_dlpimpactanalysisdefaultcommandlibrary, admin_videohubnew, admin_admincommandcenter, admin_coethemegallery, cat_apptemplatetablet.

**microsoft/teams-powerapps-app-templates**: msft_areainspection, msft_areainspectionmanager, msft_boards, msft_bulletins, msft_employeeideas, msft_employeeideasmanager, msft_getconnected, msft_howto, msft_issuereporting, msft_managebulletins, msft_manageissues, msft_milestones, msft_perspectives, msft_reviewinspections, msft_profile.

**microsoft/powercat-business-approvals-kit**: cat_businessapprovalmanagementdefaultcommandl92422, cat_businessapprovaloverridecustompage, cat_homepagereimagined, cat_settings, cat_processdesigner.
