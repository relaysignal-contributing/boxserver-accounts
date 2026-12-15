import encodeQR from "qr";
import { epoxyFetch, resetTransport } from "./transport";

import { createDeviceFlow } from "./device-flow";

export const deviceCodeAuth = (onProgress?: (message: string) => void) =>
  createDeviceFlow(epoxyFetch, {onRetry: resetTransport, onProgress});

type AuthCodeResult = Awaited<ReturnType<typeof deviceCodeAuth>> & {
	link_url: string;
	qr_svg: string;
	qr_svg_uri: string;
};

export async function startDeviceCodeAuth(): Promise<AuthCodeResult> {
	const codeGenerator = await deviceCodeAuth();
	const linkUrl = "https://microsoft.com/link?otc=" + codeGenerator.code;
	const qrSvg = encodeQR(linkUrl, "svg", {
		scale: 6,
		border: 1,
	});
	return {
		...codeGenerator,
		link_url: linkUrl,
		qr_svg: qrSvg,
		qr_svg_uri: `data:image/svg+xml;base64,${btoa(qrSvg)}`,
	};
}

async function xboxAuth(msToken: string): Promise<string> {
	const res = await epoxyFetch(
		"https://user.auth.xboxlive.com/user/authenticate",
		{
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
			},
			method: "POST",
			body: `{
			"Properties": {
				"AuthMethod": "RPS",
				"SiteName": "user.auth.xboxlive.com",
				"RpsTicket": "d=${msToken}"
			},
			"RelyingParty": "http://auth.xboxlive.com",
			"TokenType": "JWT"
 		}`,
		}
	);
	const json = await res.json();
	if (!json["Token"]) throw new Error("xbox live did not return a token");

	return json["Token"];
}

async function xstsAuth(
	xboxToken: string
): Promise<{ token: string; userHash: string }> {
	const res = await epoxyFetch(
		"https://xsts.auth.xboxlive.com/xsts/authorize",
		{
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
			},
			method: "POST",
			body: JSON.stringify({
				Properties: {
					SandboxId: "RETAIL",
					UserTokens: [xboxToken],
				},
				RelyingParty: "rp://api.minecraftservices.com/",
				TokenType: "JWT",
			}),
		}
	);
	const json = await res.json();

	const xboxError = json["XErr"];
	if (xboxError) {
		switch (xboxError) {
			case 2148916227:
				throw new Error("xsts says this account is banned from xbox");
			case 2148916233:
				throw new Error("xsts says this account does not have a xbox account");
			case 2148916235:
				throw new Error(
					"xsts says xbox live is not available in this account's country"
				);
			case 2148916236:
			case 2148916237:
				throw new Error("xsts says this account needs adult verification");
			case 2148916238:
				throw new Error(
					"xsts says this account is under 18 and needs to be added to a family"
				);
			case 2148916262:
			default:
				throw new Error(`xsts error: ${xboxError}`);
		}
	}

	const token = json["Token"];
	if (!token) throw new Error("xsts did not return a token");
	let userHash: string;
	try {
		userHash = json["DisplayClaims"]["xui"][0]["uhs"];
	} catch (err) {
		throw new Error("xsts did not return user hash");
	}

	return { token, userHash };
}

async function mcAuth(xstsToken: string, xstsHash: string): Promise<string> {
	const res = await epoxyFetch(
		"https://api.minecraftservices.com/authentication/login_with_xbox",
		{
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
			},
			method: "POST",
			body: JSON.stringify({
				identityToken: `XBL3.0 x=${xstsHash};${xstsToken}`,
			}),
		}
	);
	const json = await res.json();
	const token = json["access_token"];
	if (!token) throw new Error(res.status === 403 ? "Minecraft rejected this app or account. Microsoft may require app approval; try signing in again. (HTTP 403)" : "Minecraft could not create a session. Please try again.");

	return token;
}

export async function checkOwnership(mcToken: string): Promise<boolean> {
	const res = await epoxyFetch(
		"https://api.minecraftservices.com/entitlements/mcstore",
		{
			headers: {
				Authorization: `Bearer ${mcToken}`,
			},
		}
	);
	const json = await res.json();
	return (
		json.items?.some(
			(item: { name: string }) =>
				item.name === "product_minecraft" || item.name === "game_minecraft"
		) ?? false
	);
}

// https://gist.github.com/Plagiatus/ce5f18bc010395fc45d8553905e10f55
export interface UserInfo {
	id: string;
	name: string;
	skins: SkinInfo[];
	capes: CapeInfo[];
}
export interface AccessoryInfo {
	id: string;
	state: "ACTIVE" | "INACTIVE";
	url: string;
}
export interface SkinInfo extends AccessoryInfo {
	variant: string;
}
export interface CapeInfo extends AccessoryInfo {
	alias: string;
}

export async function getProfile(mcToken: string): Promise<UserInfo> {
	const res = await epoxyFetch(
		"https://api.minecraftservices.com/minecraft/profile",
		{
			headers: {
				Authorization: `Bearer ${mcToken}`,
			},
		}
	);
	const json = await res.json();
	if (!json["id"] || !json["name"])
		throw new Error(res.status === 404 ? "This Microsoft account has no Minecraft Java profile. Use an account that owns Java Edition." : "Minecraft could not load your Java profile. Please sign in again.");

	return json;
}

export async function minecraftAuth(msToken: string): Promise<string> {
	const xboxToken = await xboxAuth(msToken);
	const xstsInfo = await xstsAuth(xboxToken);
	return mcAuth(xstsInfo.token, xstsInfo.userHash);
}

export async function joinServer(
	mcToken: string,
	digest: string,
	uuid: string
) {
	const res = await epoxyFetch(
		"https://sessionserver.mojang.com/session/minecraft/join",
		{
			headers: {
				"Content-Type": "application/json",
			},
			method: "POST",
			body: JSON.stringify({
				selectedProfile: uuid,
				serverId: digest,
				accessToken: mcToken,
			}),
		}
	);
}
