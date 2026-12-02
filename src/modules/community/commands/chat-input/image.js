const { SlashCommandBuilder } = require("discord.js");
const { DomainRuleError } = require("../../../../app/errors/errors");
const { commandMetadata } = require("../../../../interactions/contracts");
const { legacyT } = require("../../../tempvc/utils/panel");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("image")
    .setDescription("Convert an uploaded image to a direct Discord CDN URL")
    .addAttachmentOption((option) =>
      option.setName("file").setDescription("Image attachment").setRequired(true),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "utilities",
    module: "community",
    defaultVisibility: "public",
    tags: ["image", "cdn"],
  }),
  async execute({ interaction, responder }) {
    const file = interaction.options.getAttachment("file", true);
    const isImage =
      file.contentType?.startsWith("image/") ||
      /\.(png|jpg|jpeg|gif|webp|svg)$/i.test(file.name || "");
    if (!isImage) throw new DomainRuleError(legacyT(interaction, "commands.image.invalid_file"));
    await responder.reply({
      content: legacyT(interaction, "commands.image.success", { url: file.url }),
      visibility: "public",
    });
  },
};
