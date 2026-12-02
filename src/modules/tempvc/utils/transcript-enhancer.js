function sanitizeMessagesForTranscript(messages) {
  return messages.map((msg) => {
    if (!msg.author) {
      const cloned = Object.create(msg);
      cloned.author = {
        id: "000000000000000000",
        username: "Unknown User",
        discriminator: "0000",
        tag: "Unknown User#0000",
        bot: false,
        avatar: null,
        displayAvatarURL: () => "https://discord.com/assets/c09a1f0564344d9f7092.png",
        avatarURL: () => "https://discord.com/assets/c09a1f0564344d9f7092.png",
      };
      return cloned;
    }

    const cloned = Object.create(msg);
    cloned.author = Object.create(msg.author);

    const forceStatic = false;
    const avatarUrl =
      msg.author.displayAvatarURL?.({ forceStatic, size: 256 }) ??
      msg.author.avatarURL?.({ forceStatic, size: 256 }) ??
      (msg.author.avatar
        ? `https://cdn.discordapp.com/avatars/${msg.author.id}/${msg.author.avatar}.${msg.author.avatar.startsWith("a_") ? "gif" : "png"}?size=256`
        : "https://discord.com/assets/c09a1f0564344d9f7092.png");

    cloned.author.displayAvatarURL = () => avatarUrl;
    cloned.author.avatarURL = () => avatarUrl;
    return cloned;
  });
}

async function injectDecorationsAndOwner(app, guild, messages, transcriptHtml, ownerId = null) {
  const uniqueUsers = new Set(
    messages.map((m) => m.author?.id).filter((id) => id && id !== "000000000000000000"),
  );
  const decorations = new Map();

  for (const userId of uniqueUsers) {
    try {
      const user = await guild.client.users.fetch(userId);
      const decUrl = user.avatarDecorationURL?.({ forceStatic: false, size: 160 });
      if (decUrl) {
        decorations.set(userId, decUrl);
      }
    } catch (error) {
      if (app) app.logger.debug({ error, userId }, "could not fetch user for avatar decoration");
    }
  }

  let html = transcriptHtml;

  if (ownerId) {
    let ownerTag = "Unknown User";
    let ownerAvatarUrl = "https://discord.com/assets/c09a1f0564344d9f7092.png";
    let ownerDecorationHtml = "";

    try {
      const ownerMember = await guild.members.fetch(ownerId).catch(() => null);
      if (ownerMember) {
        ownerTag = ownerMember.user.tag;
        ownerAvatarUrl = ownerMember.user.displayAvatarURL({ extension: "png", size: 128 });

        const decUrl = ownerMember.user.avatarDecorationURL?.({ forceStatic: false, size: 128 });
        if (decUrl) {
          ownerDecorationHtml = `
          <img src="${decUrl}" style="position: absolute; top: -11%; left: -11%; width: 122%; height: 122%; pointer-events: none; z-index: 10;" />
          `;
        }
      }
    } catch (err) {
      if (app)
        app.logger.debug({ err, ownerId }, "could not fetch owner member for transcript banner");
    }

    const bannerHtml = `
<div style="background: linear-gradient(135deg, rgba(88, 101, 242, 0.12), rgba(17, 18, 20, 0.85)); border-left: 4px solid #5865F2; border-top: 1px solid rgba(88, 101, 242, 0.25); border-right: 1px solid rgba(88, 101, 242, 0.25); border-bottom: 1px solid rgba(88, 101, 242, 0.25); padding: 16px 20px; border-radius: 12px; font-family: sans-serif; margin: 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.24); backdrop-filter: blur(8px);">
  <div style="display: flex; align-items: center; gap: 16px;">
    <!-- Owner Avatar Container -->
    <div style="position: relative; width: 50px; height: 50px; flex-shrink: 0; display: inline-block; overflow: visible;">
      <div style="width: 100%; height: 100%; border-radius: 50%; overflow: hidden; border: 2px solid #5865F2;">
        <img src="${ownerAvatarUrl}" style="width: 100%; height: 100%; object-fit: cover;" />
      </div>
      ${ownerDecorationHtml}
    </div>
    
    <div>
      <div style="display: flex; align-items: center; gap: 8px;">
        <span style="color: #5865F2; font-weight: 800; font-size: 14px; letter-spacing: 0.5px;">صاحب الروم • Room Owner</span>
        <span style="font-size: 14px;">👑</span>
      </div>
      <div style="margin-top: 6px; font-size: 15px; font-weight: 600; color: #ffffff; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span style="color: #e3e5e8; background: rgba(88, 101, 242, 0.25); padding: 3px 8px; border-radius: 4px; font-weight: 500; font-size: 13px; display: inline-flex; align-items: center; gap: 2px; border: 1px solid rgba(88, 101, 242, 0.15);">
          <span style="color: #5865f2; font-weight: bold;">@</span>${ownerTag}
        </span>
        <span style="color: rgba(255, 255, 255, 0.45); font-size: 13px; font-weight: normal; font-family: monospace;">(${ownerId})</span>
      </div>
    </div>
  </div>
  
  <!-- Right badge -->
  <div style="background: rgba(88, 101, 242, 0.15); border: 1px solid rgba(88, 101, 242, 0.3); padding: 6px 12px; border-radius: 20px; color: #5865F2; font-size: 12px; font-weight: bold; letter-spacing: 0.5px; text-transform: uppercase; font-family: sans-serif; display: flex; align-items: center;">
    Temp VC
  </div>
</div>`;

    if (html.includes("<body>")) {
      html = html.replace("<body>", `<body>${bannerHtml}`);
    } else {
      html = bannerHtml + html;
    }
  }

  const scriptAndCss = `
<style>
  .discord-author-avatar-container, .chatlog__author-avatar-container {
    position: relative;
  }
</style>
<script>
document.addEventListener("DOMContentLoaded", () => {
  const decorations = ${JSON.stringify(Array.from(decorations.entries()))};
  const decMap = new Map(decorations);

  const applyDecorations = () => {
    const messages = document.querySelectorAll("discord-message");
    messages.forEach(msg => {
      const profileId = msg.getAttribute("profile");
      if (profileId && decMap.has(profileId)) {
        const decUrl = decMap.get(profileId);
        
        let avatarImg = null;
        let parent = null;
        
        if (msg.shadowRoot) {
          avatarImg = msg.shadowRoot.querySelector(".discord-author-avatar img") || msg.shadowRoot.querySelector("img");
          if (avatarImg) parent = avatarImg.parentNode;
        } else {
          avatarImg = msg.querySelector(".discord-author-avatar img") || msg.querySelector(".discord-avatar img") || msg.querySelector("img[src*='avatar']");
          if (avatarImg) parent = avatarImg.parentNode;
        }
        
        if (avatarImg && parent && !parent.querySelector(".avatar-decoration")) {
          parent.style.position = "relative";
          parent.style.overflow = "visible";
          parent.style.display = "inline-block";
          
          const decImg = document.createElement("img");
          decImg.src = decUrl;
          decImg.className = "avatar-decoration";
          decImg.style.position = "absolute";
          decImg.style.top = "-11%";
          decImg.style.left = "-11%";
          decImg.style.width = "122%";
          decImg.style.height = "122%";
          decImg.style.zIndex = "10";
          decImg.style.pointerEvents = "none";
          parent.appendChild(decImg);
        }
      }
    });

    const avatarImages = document.querySelectorAll(".chatlog__avatar");
    avatarImages.forEach(img => {
      const msgGroup = img.closest(".chatlog__message-group");
      if (msgGroup) {
        const authorNameEl = msgGroup.querySelector(".chatlog__author-name") || msgGroup.querySelector("[data-id]");
        const authorId = authorNameEl ? (authorNameEl.getAttribute("data-id") || authorNameEl.getAttribute("data-author-id")) : null;
        if (authorId && decMap.has(authorId)) {
          const parent = img.parentNode;
          if (parent && !parent.querySelector(".avatar-decoration")) {
            const decUrl = decMap.get(authorId);
            parent.style.position = "relative";
            parent.style.overflow = "visible";
            parent.style.display = "inline-block";
            
            const decImg = document.createElement("img");
            decImg.src = decUrl;
            decImg.className = "avatar-decoration";
            decImg.style.position = "absolute";
            decImg.style.top = "-11%";
            decImg.style.left = "-11%";
            decImg.style.width = "122%";
            decImg.style.height = "122%";
            decImg.style.zIndex = "10";
            decImg.style.pointerEvents = "none";
            parent.appendChild(decImg);
          }
        }
      }
    });
  };

  applyDecorations();
  const interval = setInterval(applyDecorations, 200);
  setTimeout(() => clearInterval(interval), 6000);
  
  const observer = new MutationObserver(applyDecorations);
  observer.observe(document.body, { childList: true, subtree: true });
});
</script>
`;

  if (html.includes("</body>")) {
    html = html.replace("</body>", `${scriptAndCss}</body>`);
  } else {
    html = html + scriptAndCss;
  }

  return html;
}

module.exports = {
  sanitizeMessagesForTranscript,
  injectDecorationsAndOwner,
};
