import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { ChatLinkProvider } from "../../providers/ChatLinkProvider";
import { ChatPaneActionsProvider } from "../../providers/ChatPaneActionsProvider";
import { StoryWorkspaceTrpcProvider } from "../Transcript/fixtureProviders";
import { ChatImage } from "./ChatImage";

const openLink = fn(() => true);
const readImage = fn(() => null);

/** A plain picture of this size, as base64. */
function pictureOf(width: number, height: number): string {
	const canvas = document.createElement("canvas");
	Object.assign(canvas, { width, height });
	const context = canvas.getContext("2d");
	if (context) {
		context.fillStyle = "#3b82f6";
		context.fillRect(0, 0, width, height);
	}
	return canvas.toDataURL("image/png").split(",")[1] ?? "";
}

const drawnAs = (width: number, height: number) => (Story: () => ReactNode) => (
	<StoryWorkspaceTrpcProvider
		answers={{ "filesystem.readChatImage": () => pictureOf(width, height) }}
	>
		<Story />
	</StoryWorkspaceTrpcProvider>
);

const meta = {
	component: ChatImage,
	args: {
		source: "file:///workspace/plans/local/large%20shot.png",
		alt: "Large screenshot",
	},
	decorators: [
		(Story) => (
			<StoryWorkspaceTrpcProvider
				answers={{ "filesystem.readChatImage": readImage }}
			>
				<ChatPaneActionsProvider
					workspaceId="cloud"
					worktreePath="/workspace"
					openLink={openLink}
				>
					<Story />
				</ChatPaneActionsProvider>
			</StoryWorkspaceTrpcProvider>
		),
	],
} satisfies Meta<typeof ChatImage>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PreviewUnavailable: Story = {
	play: async ({ canvasElement }) => {
		const button = await within(canvasElement).findByRole("button", {
			name: "Open in tab",
		});
		await expect(readImage).toHaveBeenCalledWith({
			workspaceId: "cloud",
			source: "plans/local/large%20shot.png",
		});
		await userEvent.click(button);
		await expect(openLink).toHaveBeenCalledWith(
			"plans/local/large%20shot.png",
			expect.anything(),
			"pane",
		);
	},
};

export const InsideLink: Story = {
	decorators: [
		(Story) => (
			<a href="#details">
				<ChatLinkProvider>
					<Story />
				</ChatLinkProvider>
			</a>
		),
	],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByText("Large screenshot")).toBeVisible();
		await expect(canvas.queryByRole("button")).toBeNull();
	},
};

export const OutsideWorkspace: Story = {
	args: { source: "file:///workspace-other/shot.png", alt: "" },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText("Image blocked")).toBeVisible();
		await expect(canvas.queryByRole("button")).toBeNull();
	},
};

/** An iPhone's screenshot: all of it shows, and a click opens the file. */
export const Tall: Story = {
	args: { source: "phone.png", alt: "The list on an iPhone" },
	decorators: [drawnAs(1206, 2622)],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const image = await canvas.findByAltText("The list on an iPhone");
		await waitFor(() =>
			expect(image.getBoundingClientRect().height).toBeCloseTo(420, 0),
		);
		const { width, height } = image.getBoundingClientRect();
		await expect(width / height).toBeCloseTo(1206 / 2622, 2);
		await expect(canvas.getByText("The list on an iPhone")).toBeVisible();
		openLink.mockClear();
		await userEvent.click(image);
		await expect(openLink).toHaveBeenCalledWith(
			"phone.png",
			expect.anything(),
			"pane",
		);
	},
};

export const Wide: Story = {
	args: { source: "mac.png", alt: "The list on a Mac" },
	decorators: [drawnAs(3400, 1920)],
	play: async ({ canvasElement }) => {
		const image =
			await within(canvasElement).findByAltText("The list on a Mac");
		await waitFor(() => {
			const { width, height } = image.getBoundingClientRect();
			expect(width / height).toBeCloseTo(3400 / 1920, 2);
			expect(height).toBeLessThanOrEqual(420.5);
			expect(width).toBeLessThanOrEqual(canvasElement.clientWidth);
		});
	},
};
