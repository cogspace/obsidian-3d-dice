import {
	App,
	Plugin,
	PluginSettingTab,
	Setting,
	MarkdownPostProcessorContext,
} from "obsidian";
import {
	Decoration,
	DecorationSet,
	ViewPlugin,
	ViewUpdate,
} from "@codemirror/view";
import { RangeSetBuilder } from "@codemirror/state";
// @ts-ignore
import DiceBox from "@3d-dice/dice-box-threejs";

interface Obsidian3dDiceSettings {
	// dice color
	diceColor: string;
	numberColor: string;
	// dice emoji toggle
	showDiceEmoji: boolean;
}

interface RollResult {
	sets: DiceSet[];
	modifier: number;
	total: number;
	notation: string;
}

interface DiceSet {
	num: number;
	sides: number;
	total: number;
}

const diceRegex = /[+-]\d+|\d{0,2}d(100|20|12|10|8|6|4|3|2)( ?[+-] ?\d+)?/g;

const DEFAULT_SETTINGS: Obsidian3dDiceSettings = {
	diceColor: "#5221a7",
	numberColor: "#ffffff",
	showDiceEmoji: true,
};

// Create a decoration mark for dice expressions
const createDiceMark = (plugin: DiceBoxPlugin, diceExpression: string) =>
	Decoration.mark({
		class: "dice-expression",
		attributes: {
			title: "Click to roll " + diceExpression,
			"data-dice": diceExpression,
		},
	});

// ViewPlugin to detect and decorate dice expressions in Live Preview
const diceViewPlugin = (plugin: DiceBoxPlugin) =>
	ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;

			constructor(view: any) {
				this.decorations = this.buildDecorations(view);
				this.setupClickHandler(view);
			}

			update(update: ViewUpdate) {
				if (update.docChanged || update.viewportChanged) {
					this.decorations = this.buildDecorations(update.view);
				}
			}

			setupClickHandler(view: any) {
				view.dom.addEventListener("click", (e: MouseEvent) => {
					const target = e.target as HTMLElement;
					if (target.classList.contains("dice-expression")) {
						e.preventDefault();
						const diceExpression = target.getAttribute("data-dice");
						if (diceExpression) {
							plugin.rollDice(diceExpression);
						}
					}
				});
			}

			buildDecorations(view: any) {
				const builder = new RangeSetBuilder<Decoration>();

				for (let { from, to } of view.visibleRanges) {
					const text = view.state.doc.sliceString(from, to);
					let match;
					while ((match = diceRegex.exec(text)) !== null) {
						const start = from + match.index;
						const end = start + match[0].length;

						builder.add(
							start,
							end,
							createDiceMark(plugin, match[0])
						);
					}
				}

				return builder.finish();
			}
		},
		{
			decorations: (v) => v.decorations,
		}
	);

class Obsidian3dDiceSettingTab extends PluginSettingTab {
	plugin: DiceBoxPlugin;
	previewEl: HTMLElement | null = null;

	constructor(app: App, plugin: DiceBoxPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	updatePreview(): void {
		if (this.previewEl) {
			this.previewEl.style.backgroundColor =
				this.plugin.settings.diceColor;
			this.previewEl.style.color = this.plugin.settings.numberColor;
		}
	}

	display(): void {
		const { containerEl } = this;

		containerEl.empty();

		containerEl.createEl("h2", { text: "3D Dice Settings" });

		containerEl.createEl("p", {
			text: "Customize the appearance of your 3D dice",
			cls: "setting-item-description",
		});

		new Setting(containerEl)
			.setName("Dice Color")
			.setDesc("Choose the main color for your dice")
			.addColorPicker((color) =>
				color
					.setValue(this.plugin.settings.diceColor)
					.onChange(async (value) => {
						this.plugin.settings.diceColor = value;
						await this.plugin.saveSettings();
						await this.plugin.updateDiceColors();
						this.updatePreview();
					})
			);

		new Setting(containerEl)
			.setName("Number Color")
			.setDesc("Choose the color for the numbers on the dice faces")
			.addColorPicker((color) =>
				color
					.setValue(this.plugin.settings.numberColor)
					.onChange(async (value) => {
						this.plugin.settings.numberColor = value;
						await this.plugin.saveSettings();
						await this.plugin.updateDiceColors();
						this.updatePreview();
					})
			);

		new Setting(containerEl)
			.setName("Show Dice Emoji")
			.setDesc("Show 🎲 emoji before dice expressions")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showDiceEmoji)
					.onChange(async (value) => {
						this.plugin.settings.showDiceEmoji = value;
						await this.plugin.saveSettings();
						this.plugin.updateDiceEmojiDisplay();
					})
			);

		// Add a preview section
		new Setting(containerEl)
			.setName("Color Preview")
			.setDesc("Current dice color combination")
			.setClass("dice-color-preview-setting");

		this.previewEl = containerEl.createEl("div", {
			cls: "dice-color-preview",
		});
		this.previewEl.style.cssText = `
			width: 60px;
			height: 60px;
			border-radius: 8px;
			display: flex;
			align-items: center;
			justify-content: center;
			font-size: 24px;
			font-weight: bold;
			margin: 10px 0;
			border: 2px solid var(--background-modifier-border);
			background-color: ${this.plugin.settings.diceColor};
			color: ${this.plugin.settings.numberColor};
		`;
		this.previewEl.textContent = "6";

		// Color presets section
		containerEl.createEl("h2", { text: "Color Presets" });

		const presetsContainer = containerEl.createEl("div", {
			cls: "dice-presets-container",
		});
		presetsContainer.style.cssText = `
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
			gap: 10px;
			margin: 15px 0;
		`;

		const colorPresets = [
			{ name: "Obsidian", dice: "#5221a7", numbers: "#ffffff" },
			{ name: "Fighter", dice: "#dc143c", numbers: "#ffffff" },
			{ name: "Cleric", dice: "#4169e1", numbers: "#ffffff" },
			{ name: "Ranger", dice: "#228b22", numbers: "#ffffff" },
			{ name: "Wizard", dice: "#8b008b", numbers: "#ffd700" },
			{ name: "Rogue", dice: "#000000", numbers: "#ffd700" },
			{ name: "Sorcerer", dice: "#ff4500", numbers: "#ffffff" },
			{ name: "Classic", dice: "#ffffff", numbers: "#000000" },
			{ name: "Inverse", dice: "#000000", numbers: "#ffffff" },
			{ name: "Ice Blue", dice: "#00ced1", numbers: "#ffffff" },
			{ name: "Commander", dice: "#003366", numbers: "#ffffff" },
			{ name: "Bubblegum", dice: "#ff69b4", numbers: "#ffffff" },
			{ name: "Sunflower", dice: "#ffeb3b", numbers: "#311d05ff" },
			{ name: "Copper", dice: "#b87333", numbers: "#ffffff" },
			{ name: "Steel", dice: "#708090", numbers: "#ffffff" },
			{ name: "Lavender", dice: "#9966cc", numbers: "#ffffff" },
			{ name: "Hacker", dice: "#1c1c1c", numbers: "#00ff00" },
			{ name: "Biohazard", dice: "#39ff14", numbers: "#000000" },
			{ name: "Cyberpunk", dice: "#ff00ff", numbers: "#00ffff" },
			{ name: "Neon", dice: "#0f0f0f", numbers: "#ff1493" },
		];

		colorPresets.forEach((preset) => {
			const presetButton = presetsContainer.createEl("button", {
				text: preset.name,
				cls: "dice-preset-button",
			});
			presetButton.style.cssText = `
				background-color: ${preset.dice};
				color: ${preset.numbers};
				border: 2px solid var(--background-modifier-border);
				border-radius: 6px;
				padding: 8px;
				cursor: pointer;
				font-size: 12px;
				font-weight: bold;
				transition: transform 0.2s ease;
			`;

			presetButton.addEventListener("mouseover", () => {
				presetButton.style.transform = "scale(1.05)";
			});

			presetButton.addEventListener("mouseout", () => {
				presetButton.style.transform = "scale(1)";
			});

			presetButton.addEventListener("click", async () => {
				this.plugin.settings.diceColor = preset.dice;
				this.plugin.settings.numberColor = preset.numbers;
				await this.plugin.saveSettings();
				await this.plugin.updateDiceColors();
				this.display(); // Refresh the settings display to update color pickers
			});
		});
	}
}

export default class DiceBoxPlugin extends Plugin {
	settings: Obsidian3dDiceSettings;
	diceBox: DiceBox;
	diceCanvas: HTMLCanvasElement;
	resultDisplay: HTMLDivElement;

	async onload() {
		await this.loadSettings();

		this.addSettingTab(new Obsidian3dDiceSettingTab(this.app, this));

		// Markdown post processor to handle dice expressions in Reading mode
		this.registerMarkdownPostProcessor((element, context) => {
			this.processDiceExpressions(element, context);
		});

		// Register editor extension for Live Preview mode
		this.registerEditorExtension(diceViewPlugin(this));

		this.initDiceBox();

		// Set initial dice emoji display state
		this.updateDiceEmojiDisplay();

		console.log("DiceBoxPlugin initialized");
	}

	async initDiceBox() {
		this.diceBox = new DiceBox("body", {
			theme_customColorset: {
				background: this.settings.diceColor,
				foreground: this.settings.numberColor,
			},
			onRollComplete: (result: RollResult) => {
				console.log("Dice roll results:", result);
				const s = `${result.notation} = ${result.total}`;

				this.resultDisplay.innerHTML = s;
				this.resultDisplay.style.opacity = "1";
			},
		});

		await this.diceBox.initialize();

		this.diceCanvas = this.diceBox.renderer.domElement;

		this.diceBox.renderer.domElement.addEventListener(
			"pointerdown",
			(e: PointerEvent) => {
				e.stopPropagation();
				this.hideDiceBox();
			}
		);

		this.resultDisplay = document.createElement("div");
		this.resultDisplay.style.position = "absolute";
		this.resultDisplay.style.top = "50%";
		this.resultDisplay.style.left = "50%";
		this.resultDisplay.style.transform = "translate(-50%, -50%)";
		this.resultDisplay.style.padding = "10px";
		this.resultDisplay.style.backgroundColor =
			"var(--background-secondary)";
		this.resultDisplay.style.fontSize = "24px";
		this.resultDisplay.style.borderRadius = "8px";
		this.resultDisplay.style.zIndex = "9999999999999";
		this.resultDisplay.style.transition = "opacity 0.5s";
		this.resultDisplay.style.opacity = "0";
		this.resultDisplay.style.pointerEvents = "none";

		document.body.appendChild(this.resultDisplay);

		this.diceBox.renderer.domElement.style.position = "absolute";
		this.diceBox.renderer.domElement.style.top = "0";
		this.diceBox.renderer.domElement.style.zIndex = "999999999999";
		this.hideDiceBox();
	}

	showDiceBox() {
		this.diceBox.renderer.domElement.style.display = "block";
	}

	hideDiceBox() {
		this.diceBox.renderer.domElement.style.display = "none";
		this.resultDisplay.style.opacity = "0";
	}

	rollDice(expression: string) {
		// Handle bare modifier as d20 roll
		if (/^[+-]\d+$/.test(expression)) {
			expression = `d20${expression}`;
		}
		this.showDiceBox();
		console.log("Rolling dice:", expression);
		this.diceBox.roll(expression);
	}

	processDiceExpressions(
		element: HTMLElement,
		context: MarkdownPostProcessorContext
	) {
		// Find all text nodes in the element
		const walker = document.createTreeWalker(
			element,
			NodeFilter.SHOW_TEXT,
			null
		);

		const textNodes: Text[] = [];
		let node;
		while ((node = walker.nextNode())) {
			textNodes.push(node as Text);
		}

		// Process each text node
		textNodes.forEach((textNode) => {
			const text = textNode.textContent || "";
			const matches = Array.from(text.matchAll(diceRegex));

			if (matches.length > 0) {
				// Create a document fragment to hold the new content
				const fragment = document.createDocumentFragment();
				let lastIndex = 0;

				matches.forEach((match) => {
					// Add text before the match
					if (match.index! > lastIndex) {
						fragment.appendChild(
							document.createTextNode(
								text.slice(lastIndex, match.index)
							)
						);
					}

					// Create clickable link for the dice expression
					const link = document.createElement("a");

					link.textContent = match[0];
					link.className = "dice-expression";

					link.addEventListener("click", (e) => {
						e.preventDefault();
						this.rollDice(match[0]);
					});

					fragment.appendChild(link);
					lastIndex = match.index! + match[0].length;
				});

				// Add remaining text after the last match
				if (lastIndex < text.length) {
					fragment.appendChild(
						document.createTextNode(text.slice(lastIndex))
					);
				}

				// Replace the text node with the fragment
				textNode.parentNode?.replaceChild(fragment, textNode);
			}
		});
	}

	onunload(): void {
		this.diceCanvas?.remove();
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			await this.loadData()
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	async updateDiceColors() {
		if (this.diceBox) {
			// Update the dice box theme with new colors
			this.diceBox.updateConfig({
				theme_customColorset: {
					background: this.settings.diceColor,
					foreground: this.settings.numberColor,
				},
			});
		}
	}

	updateDiceEmojiDisplay() {
		// Toggle the dice-emoji-hidden class on the body element
		if (this.settings.showDiceEmoji) {
			document.body.removeClass("dice-emoji-hidden");
		} else {
			document.body.addClass("dice-emoji-hidden");
		}
	}
}
