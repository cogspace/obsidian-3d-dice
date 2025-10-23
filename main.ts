import { Plugin, MarkdownPostProcessorContext, Notice } from "obsidian";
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

const diceRegex = /\d{0,2}d(100|20|12|10|8|6|4|3|2)([+-]\d+)?/g;

const DEFAULT_SETTINGS: Obsidian3dDiceSettings = {
	diceColor: "#5221a7",
	numberColor: "#ffffff",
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

export default class DiceBoxPlugin extends Plugin {
	settings: Obsidian3dDiceSettings;
	diceBox: DiceBox;
	diceCanvas: HTMLCanvasElement;
	resultDisplay: HTMLDivElement;

	async onload() {
		await this.loadSettings();

		// Markdown post processor to handle dice expressions in Reading mode
		this.registerMarkdownPostProcessor((element, context) => {
			this.processDiceExpressions(element, context);
		});

		// Register editor extension for Live Preview mode
		this.registerEditorExtension(diceViewPlugin(this));

		this.initDiceBox();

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
				new Notice(s);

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
		// center of the body
		this.resultDisplay.style.top = "50%";
		this.resultDisplay.style.left = "50%";
		this.resultDisplay.style.transform = "translate(-50%, -50%)";
		this.resultDisplay.style.padding = "10px";
		this.resultDisplay.style.backgroundColor =
			"var(--background-secondary)";
		this.resultDisplay.style.fontSize = "24px";
		this.resultDisplay.style.borderRadius = "8px";
		this.resultDisplay.style.zIndex = "9999999999999";
		// this.resultDisplay.style.display = "none"; // hidden by default
		this.resultDisplay.innerHTML = "d20 (19) + 12 = 31"; // example text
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
		this.showDiceBox();
		console.log("Rolling dice:", expression);
		this.diceBox.roll(expression);
	}

	processDiceExpressions(
		element: HTMLElement,
		context: MarkdownPostProcessorContext
	) {
		// Regex to match dice expressions like "d20", "2d6", "3d8+5", "1d4-2"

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
}
