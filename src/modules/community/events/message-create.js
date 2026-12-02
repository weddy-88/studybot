const { Events } = require("discord.js");
const { ObjectId } = require("mongodb");

const EXTERNAL_MOD_COMMANDS = Object.freeze({
  addrole: "role",
  ban: "ban",
  b: "ban",
  giverole: "role",
  kick: "kick",
  k: "kick",
  mute: "timeout",
  role: "role",
  roleadd: "role",
  roleremove: "role",
  softban: "ban",
  tempban: "ban",
  tempmute: "timeout",
  timeout: "timeout",
  unban: "ban",
  unmute: "timeout",
  warn: "moderation",
});

module.exports = {
  kind: "event",
  event: Events.MessageCreate,
  async execute(app, message) {
    if (!message.guild) return;

    // Cache the message in our custom memory cache to handle deletions of uncached messages!
    app.messageCache = app.messageCache || new Map();
    app.messageCache.set(message.id, {
      content: message.content,
      author: message.author,
      embeds: message.embeds,
      attachments: message.attachments ? [...message.attachments.values()] : [],
      channelId: message.channelId,
      createdTimestamp: message.createdTimestamp,
    });
    // Keep cache size bounded (e.g. max 5000 messages)
    if (app.messageCache.size > 5000) {
      const firstKey = app.messageCache.keys().next().value;
      app.messageCache.delete(firstKey);
    }

    // Cache the message for temp VC transcripts if it's in the target category
    const targetCategory = "1382976075319087156";
    let isTempVcTextChannel = false;
    if (message.channel?.parentId === targetCategory) {
      isTempVcTextChannel = true;
    } else if (message.guild) {
      const cachedChan = message.guild.channels.cache.get(message.channelId);
      if (cachedChan?.parentId === targetCategory) {
        isTempVcTextChannel = true;
      }
    }

    if (isTempVcTextChannel) {
      const tempVoiceService = app.services.tempVoice;
      if (tempVoiceService) {
        tempVoiceService.tempVcMessageCache = tempVoiceService.tempVcMessageCache || new Map();
        const channelId = message.channelId;
        if (!tempVoiceService.tempVcMessageCache.has(channelId)) {
          tempVoiceService.tempVcMessageCache.set(channelId, []);
        }
        const cached = tempVoiceService.tempVcMessageCache.get(channelId);
        // Deduplicate messages in cache to avoid duplicates in edge cases
        if (!cached.some((m) => m.id === message.id)) {
          cached.push(message);
          if (cached.length > 1000) cached.shift();
        }
      }
    }

    // Handle pending interactive proof uploads
    if (app.pendingProofUploads && app.pendingProofUploads.has(message.author.id)) {
      const state = app.pendingProofUploads.get(message.author.id);
      if (state.channelId === message.channelId) {
        if (Date.now() > state.expiresAt) {
          app.pendingProofUploads.delete(message.author.id);
        } else {
          const contentTrimmed = message.content?.trim();
          if (contentTrimmed === "إلغاء" || contentTrimmed === "cancel") {
            app.pendingProofUploads.delete(message.author.id);
            await message.delete().catch(() => null);
            const msg = await message.channel.send("❌ تم إلغاء رفع الأدلة.");
            setTimeout(() => msg.delete().catch(() => null), 4000);
            return;
          }

          const urlRegex = /(https?:\/\/[^\s]+)/gi;
          const textUrls = message.content?.match(urlRegex) || [];

          const attachmentsToProcess = [...message.attachments.values()];
          if (message.messageSnapshots && message.messageSnapshots.size > 0) {
            for (const snapshot of message.messageSnapshots.values()) {
              if (snapshot.attachments && snapshot.attachments.size > 0) {
                attachmentsToProcess.push(...snapshot.attachments.values());
              }
            }
          }

          const imageAttachments = attachmentsToProcess.filter((a) => {
            const isImgType = /^image\//i.test(a.contentType ?? "");
            const isImgExt = /\.(png|jpg|jpeg|gif|webp)$/i.test(a.name || a.url || "");
            return isImgType || isImgExt || a.url;
          });

          const proofUrlsToProcess = [...imageAttachments.map((a) => a.url), ...textUrls];

          if (proofUrlsToProcess.length > 0) {
            app.pendingProofUploads.delete(message.author.id);
            await message.delete().catch(() => null);

            const statusMsg = await message.channel.send("⏳ جاري رفع الصور وتحديث الكارت...");

            const { uploadToCloudinary } = require("../services/cloudinary.service");
            const uploaded = await Promise.all(
              proofUrlsToProcess
                .slice(0, 9)
                .map((url) => uploadToCloudinary(url).catch(() => null)),
            );
            const validUrls = uploaded.filter(Boolean);

            if (validUrls.length > 0) {
              if (state.type === "blacklist") {
                const col = await app.mongo.collection("blacklists");
                const doc = await col.findOne({ _id: state.recordId });
                if (doc) {
                  const merged = validUrls.slice(0, 9);
                  await col.updateOne(
                    { _id: state.recordId },
                    {
                      $set: {
                        proof_url: merged[0] || null,
                        proof_urls: merged,
                        updated_at: new Date(),
                      },
                    },
                  );

                  // Rebuild and edit original message
                  const user = await app.client.users.fetch(doc.user_id).catch(() => null);
                  if (user && doc.notification_channel_id && doc.notification_message_id) {
                    const channel =
                      message.guild.channels.cache.get(doc.notification_channel_id) ||
                      (await message.guild.channels
                        .fetch(doc.notification_channel_id)
                        .catch(() => null));
                    if (channel) {
                      const cardMsg = await channel.messages
                        .fetch(doc.notification_message_id)
                        .catch(() => null);
                      if (cardMsg?.edit) {
                        const updatedDoc = await col.findOne({ _id: state.recordId });
                        const {
                          buildBlacklistPayload,
                        } = require("../services/blacklist-card.service");
                        const payload = await buildBlacklistPayload(
                          app.services.blacklist.toBlacklistRecord(updatedDoc),
                          user,
                          message.guild,
                          updatedDoc.status,
                        );
                        await cardMsg.edit(payload).catch(() => null);
                      }
                    }
                  }
                }
              } else if (state.type === "unban") {
                const col = await app.mongo.collection("scheduled_unbans");
                const doc = await col.findOne({ _id: state.recordId });
                if (doc) {
                  const merged = validUrls.slice(0, 9);
                  await col.updateOne(
                    { _id: state.recordId },
                    {
                      $set: {
                        proof_url: merged[0] || null,
                        proof_urls: merged,
                        updated_at: new Date(),
                      },
                    },
                  );

                  // Rebuild and edit original message
                  const user = await app.client.users.fetch(doc.user_id).catch(() => null);
                  if (user && doc.notification_channel_id && doc.notification_message_id) {
                    const channel =
                      message.guild.channels.cache.get(doc.notification_channel_id) ||
                      (await message.guild.channels
                        .fetch(doc.notification_channel_id)
                        .catch(() => null));
                    if (channel) {
                      const cardMsg = await channel.messages
                        .fetch(doc.notification_message_id)
                        .catch(() => null);
                      if (cardMsg?.edit) {
                        const updatedDoc = await col.findOne({ _id: state.recordId });
                        const {
                          toScheduledUnban,
                        } = require("../../../database/mongo/community-documents");
                        const {
                          buildUnbanNotificationPayload,
                        } = require("../services/unban-card.service");
                        const payload = await buildUnbanNotificationPayload(
                          toScheduledUnban(updatedDoc),
                          user,
                          message.guild,
                          updatedDoc.reason,
                          updatedDoc.status,
                        );
                        await cardMsg.edit(payload).catch(() => null);
                      }
                    }
                  }
                }
              }
            } else {
              await statusMsg.delete().catch(() => null);
              const failMsg = await message.channel.send(
                "❌ لم يتم العثور على صور أو روابط صالحة للرفع أو حدث فشل في الرفع.",
              );
              setTimeout(() => failMsg.delete().catch(() => null), 4000);
            }
            return;
          } else {
            const newReason = message.content?.trim();
            if (newReason) {
              app.pendingProofUploads.delete(message.author.id);
              await message.delete().catch(() => null);

              const statusMsg = await message.channel.send("⏳ جاري تحديث السبب وتعديل الكارت...");

              if (state.type === "blacklist") {
                const col = await app.mongo.collection("blacklists");
                const doc = await col.findOne({ _id: state.recordId });
                if (doc) {
                  await col.updateOne(
                    { _id: state.recordId },
                    { $set: { reason: newReason, updated_at: new Date() } },
                  );

                  const user = await app.client.users.fetch(doc.user_id).catch(() => null);
                  if (user && doc.notification_channel_id && doc.notification_message_id) {
                    const channel =
                      message.guild.channels.cache.get(doc.notification_channel_id) ||
                      (await message.guild.channels
                        .fetch(doc.notification_channel_id)
                        .catch(() => null));
                    if (channel) {
                      const cardMsg = await channel.messages
                        .fetch(doc.notification_message_id)
                        .catch(() => null);
                      if (cardMsg?.edit) {
                        const updatedDoc = await col.findOne({ _id: state.recordId });
                        const {
                          buildBlacklistPayload,
                        } = require("../services/blacklist-card.service");
                        const payload = await buildBlacklistPayload(
                          app.services.blacklist.toBlacklistRecord(updatedDoc),
                          user,
                          message.guild,
                          updatedDoc.status,
                        );
                        await cardMsg.edit(payload).catch(() => null);
                      }
                    }
                  }
                }

                await statusMsg.delete().catch(() => null);
                const successMsg = await message.channel.send(
                  "✅ تم تحديث سبب البلاك ليست بنجاح وتعديل الكارت!",
                );
                setTimeout(() => successMsg.delete().catch(() => null), 4000);
              } else if (state.type === "unban") {
                const col = await app.mongo.collection("scheduled_unbans");
                const doc = await col.findOne({ _id: state.recordId });
                if (doc) {
                  await col.updateOne(
                    { _id: state.recordId },
                    { $set: { reason: newReason, updated_at: new Date() } },
                  );

                  const user = await app.client.users.fetch(doc.user_id).catch(() => null);
                  if (user && doc.notification_channel_id && doc.notification_message_id) {
                    const channel =
                      message.guild.channels.cache.get(doc.notification_channel_id) ||
                      (await message.guild.channels
                        .fetch(doc.notification_channel_id)
                        .catch(() => null));
                    if (channel) {
                      const cardMsg = await channel.messages
                        .fetch(doc.notification_message_id)
                        .catch(() => null);
                      if (cardMsg?.edit) {
                        const updatedDoc = await col.findOne({ _id: state.recordId });
                        const {
                          toScheduledUnban,
                        } = require("../../../database/mongo/community-documents");
                        const {
                          buildUnbanNotificationPayload,
                        } = require("../services/unban-card.service");
                        const payload = await buildUnbanNotificationPayload(
                          toScheduledUnban(updatedDoc),
                          user,
                          message.guild,
                          updatedDoc.reason,
                          updatedDoc.status,
                        );
                        await cardMsg.edit(payload).catch(() => null);
                      }
                    }
                  }
                }

                await statusMsg.delete().catch(() => null);
                const successMsg = await message.channel.send(
                  "✅ تم تحديث سبب البان بنجاح وتعديل الكارت!",
                );
                setTimeout(() => successMsg.delete().catch(() => null), 4000);
              }
              return;
            }
          }
        }
      }
    }

    // 1. Automated setunban in the specific channel (handles GIF, even if sent by a bot!)
    if (message.channelId === "1432792589953794148") {
      const hasStopGif =
        isSpecialStopGif(message.content) ||
        (message.attachments.size > 0 && isSpecialStopGif(message.attachments.first().url));

      const hasAttachments =
        message.attachments.size > 0 ||
        (message.messageSnapshots && message.messageSnapshots.some((s) => s.attachments?.size > 0));
      // Handle raw image messages sent as follow-up proofs (no command words)
      if (
        !message.author.bot &&
        hasAttachments &&
        !hasStopGif &&
        !parseBanCommandDetails(message.content) &&
        !parseStandaloneDuration(message.content)
      ) {
        const { uploadToCloudinary } = require("../services/cloudinary.service");
        const attachmentsToProcess = [...message.attachments.values()];
        if (message.messageSnapshots && message.messageSnapshots.size > 0) {
          for (const snapshot of message.messageSnapshots.values()) {
            if (snapshot.attachments && snapshot.attachments.size > 0) {
              attachmentsToProcess.push(...snapshot.attachments.values());
            }
          }
        }

        const imageAttachments = attachmentsToProcess.filter((a) => {
          const isImgType = /^image\//i.test(a.contentType ?? "");
          const isImgExt = /\.(png|jpg|jpeg|gif|webp)$/i.test(a.name || a.url || "");
          return isImgType || isImgExt;
        });

        // Deduplicate attachments by size to prevent duplicate images
        const uniqueAttachments = [];
        const seenSizes = new Set();
        for (const a of imageAttachments) {
          if (a.size && seenSizes.has(a.size)) continue;
          if (a.size) seenSizes.add(a.size);
          uniqueAttachments.push(a);
        }

        const finalAttachments = uniqueAttachments.slice(0, 9);

        if (finalAttachments.length > 0) {
          const service = app.services.scheduledUnbans;
          const collection = await service.collection();

          // Find the latest scheduled unban created by this moderator in the last 3 minutes
          const threeMinutesAgo = new Date(Date.now() - 3 * 60 * 1000);
          const recentRecord = await collection.findOne(
            {
              guild_id: message.guild.id,
              requested_by_id: message.author.id,
              created_at: { $gte: threeMinutesAgo },
            },
            { sort: { created_at: -1 } },
          );

          if (recentRecord) {
            const uploaded = await Promise.all(
              finalAttachments.map((a) => uploadToCloudinary(a.url).catch(() => null)),
            );
            const validUrls = uploaded.filter(Boolean);
            if (validUrls.length > 0) {
              const existing =
                recentRecord.proof_urls ?? (recentRecord.proof_url ? [recentRecord.proof_url] : []);
              const merged = [...new Set([...existing, ...validUrls])].slice(0, 9);

              const updatedDoc = await collection.findOneAndUpdate(
                { _id: recentRecord._id },
                {
                  $set: {
                    proof_url: merged[0],
                    proof_urls: merged,
                    updated_at: new Date(),
                  },
                },
                { returnDocument: "after" },
              );

              // Map back to the unban record object structure
              const { toScheduledUnban } = require("../../../database/mongo/community-documents");
              const updatedRecord = toScheduledUnban(updatedDoc.value || updatedDoc);

              if (updatedRecord) {
                // Instantly update/edit the already posted Discord card!
                await service
                  .updateScheduledUnbanMessage(updatedRecord, message.guild)
                  .catch(() => null);
              }
            }
          }
        }
      }

      if (hasStopGif) {
        // First check if there is a pending trigger waiting for duration selection
        const triggerCollection = await app.mongo.collection("pending_ban_triggers");
        const pendingTrigger = await triggerCollection.findOne(
          {
            guild_id: message.guild.id,
          },
          { sort: { created_at: -1 } },
        );

        if (pendingTrigger) {
          // Schedule unban immediately with isPendingDuration: true and post it to 1522484842183397426
          const service = app.services.scheduledUnbans;
          const record = await service.schedule({
            days: 0,
            guildId: message.guild.id,
            guildName: message.guild.name,
            requestedById: pendingTrigger.moderator_id,
            userId: pendingTrigger.target_id,
            reason: pendingTrigger.reason,
            proofUrl: pendingTrigger.proof_url,
            proofUrls: pendingTrigger.proof_urls ?? null,
            isPermanent: false,
            isPendingDuration: true,
          });
          await service.postScheduledUnban(record, message.guild).catch((err) => {
            app.logger.warn({ error: err }, "Automated setunban via GIF failed");
          });

          await triggerCollection.deleteOne({ _id: pendingTrigger._id });
          return;
        }

        // Second check if there is a pending post waiting to be released
        const postCollection = await app.mongo.collection("pending_unban_posts");
        const pendingPost = await postCollection.findOne(
          {
            guild_id: message.guild.id,
          },
          { sort: { created_at: -1 } },
        );

        if (pendingPost) {
          const service = app.services.scheduledUnbans;
          const record = await service.record(pendingPost.record_id);
          if (record && !record.notificationMessageId) {
            await service.postScheduledUnban(record, message.guild).catch((err) => {
              app.logger.warn({ error: err }, "Automated setunban post release via GIF failed");
            });
          }

          await postCollection.deleteOne({ _id: pendingPost._id });
          return;
        }
      } else {
        const triggerCollection = await app.mongo.collection("pending_ban_triggers");
        const pendingTrigger = await triggerCollection.findOne(
          {
            guild_id: message.guild.id,
            moderator_id: message.author.id,
          },
          { sort: { created_at: -1 } },
        );

        const hasAttachments =
          message.attachments.size > 0 ||
          (message.messageSnapshots &&
            message.messageSnapshots.some((s) => s.attachments?.size > 0));
        // If a pending trigger exists and this message contains images, upload all (up to 5) as proof
        if (pendingTrigger && hasAttachments) {
          const { uploadToCloudinary } = require("../services/cloudinary.service");
          const attachmentsToProcess = [...message.attachments.values()];
          if (message.messageSnapshots && message.messageSnapshots.size > 0) {
            for (const snapshot of message.messageSnapshots.values()) {
              if (snapshot.attachments && snapshot.attachments.size > 0) {
                attachmentsToProcess.push(...snapshot.attachments.values());
              }
            }
          }

          const imageAttachments = attachmentsToProcess.filter((a) => {
            if (isSpecialStopGif(a.url)) return false;
            const isImgType = /^image\//i.test(a.contentType ?? "");
            const isImgExt = /\.(png|jpg|jpeg|gif|webp)$/i.test(a.name || a.url || "");
            return isImgType || isImgExt;
          });

          const uniqueAttachments = [];
          const seenSizes = new Set();
          for (const a of imageAttachments) {
            if (a.size && seenSizes.has(a.size)) continue;
            if (a.size) seenSizes.add(a.size);
            uniqueAttachments.push(a);
          }

          const finalAttachments = uniqueAttachments.slice(0, 9);

          if (finalAttachments.length > 0) {
            const uploaded = await Promise.all(
              finalAttachments.map((a) => uploadToCloudinary(a.url).catch(() => null)),
            );
            const validUrls = uploaded.filter(Boolean);
            if (validUrls.length > 0) {
              const existing =
                pendingTrigger.proof_urls ??
                (pendingTrigger.proof_url ? [pendingTrigger.proof_url] : []);
              const merged = [...new Set([...existing, ...validUrls])].slice(0, 9);
              await triggerCollection.updateOne(
                { _id: pendingTrigger._id },
                { $set: { proof_url: merged[0], proof_urls: merged } },
              );
              pendingTrigger.proof_url = merged[0];
              pendingTrigger.proof_urls = merged;
            }
          }
        }

        // If a pending trigger has no reason yet, and this message is not a duration,
        // treat its text content as the ban reason.
        if (
          pendingTrigger &&
          !pendingTrigger.reason &&
          message.content &&
          !parseStandaloneDuration(message.content)
        ) {
          const maybeReason = message.content.trim();
          if (maybeReason && !maybeReason.startsWith("!") && !maybeReason.startsWith("/")) {
            await triggerCollection.updateOne(
              { _id: pendingTrigger._id },
              { $set: { reason: maybeReason } },
            );
            pendingTrigger.reason = maybeReason;
          }
        }

        const standaloneDuration = parseStandaloneDuration(message.content);
        if (standaloneDuration) {
          if (pendingTrigger) {
            const { uploadToCloudinary } = require("../services/cloudinary.service");

            // 1. Upload any attachments present on the duration message itself
            let durationProofUrls = [];
            const hasAttachments =
              message.attachments.size > 0 ||
              (message.messageSnapshots &&
                message.messageSnapshots.some((s) => s.attachments?.size > 0));
            if (hasAttachments) {
              const attachmentsToProcess = [...message.attachments.values()];
              if (message.messageSnapshots && message.messageSnapshots.size > 0) {
                for (const snapshot of message.messageSnapshots.values()) {
                  if (snapshot.attachments && snapshot.attachments.size > 0) {
                    attachmentsToProcess.push(...snapshot.attachments.values());
                  }
                }
              }

              const imageAttachments = attachmentsToProcess.filter((a) => {
                if (isSpecialStopGif(a.url)) return false;
                const isImgType = /^image\//i.test(a.contentType ?? "");
                const isImgExt = /\.(png|jpg|jpeg|gif|webp)$/i.test(a.name || a.url || "");
                return isImgType || isImgExt;
              });

              const uniqueAttachments = [];
              const seenSizes = new Set();
              for (const a of imageAttachments) {
                if (a.size && seenSizes.has(a.size)) continue;
                if (a.size) seenSizes.add(a.size);
                uniqueAttachments.push(a);
              }

              const finalAttachments = uniqueAttachments.slice(0, 9);

              if (finalAttachments.length > 0) {
                const uploaded = await Promise.all(
                  finalAttachments.map((a) => uploadToCloudinary(a.url).catch(() => null)),
                );
                durationProofUrls = uploaded.filter(Boolean);
              }
            }

            // 2. Merge existing proofs from trigger with new proofs from this duration message
            const existingUrls =
              pendingTrigger.proof_urls ??
              (pendingTrigger.proof_url ? [pendingTrigger.proof_url] : []);
            const mergedUrls = [...new Set([...existingUrls, ...durationProofUrls])].slice(0, 9);

            const finalProofUrl = mergedUrls[0] || null;
            const finalProofUrls = mergedUrls.length > 0 ? mergedUrls : null;

            // Extract reason from non-duration lines if the trigger has no reason yet
            const finalReason = pendingTrigger.reason || standaloneDuration.reason || null;
            await triggerCollection.deleteOne({ _id: pendingTrigger._id });

            // Schedule the unban with this parsed duration and updated proofs
            const service = app.services.scheduledUnbans;
            const record = await service.schedule({
              days: standaloneDuration.isPermanent ? 0 : standaloneDuration.days,
              guildId: message.guild.id,
              guildName: message.guild.name,
              requestedById: pendingTrigger.moderator_id,
              userId: pendingTrigger.target_id,
              reason: finalReason,
              proofUrl: finalProofUrl,
              proofUrls: finalProofUrls,
              isPermanent: standaloneDuration.isPermanent,
              isPendingDuration: false,
            });

            // Create a pending unban post wait record
            const postCollection = await app.mongo.collection("pending_unban_posts");
            const pendingPostId = new ObjectId().toString();
            await postCollection.insertOne({
              _id: new ObjectId(pendingPostId),
              guild_id: message.guild.id,
              moderator_id: message.author.id,
              record_id: record.id,
              created_at: new Date(),
            });

            // Post release timeout after 5 minutes
            setTimeout(
              async () => {
                try {
                  const freshPost = await postCollection.findOne({
                    _id: new ObjectId(pendingPostId),
                  });
                  if (freshPost) {
                    const rec = await service.record(freshPost.record_id);
                    if (rec && !rec.notificationMessageId) {
                      await service.postScheduledUnban(rec, message.guild).catch(() => null);
                    }
                    await postCollection.deleteOne({ _id: new ObjectId(pendingPostId) });
                  }
                } catch (err) {
                  app.logger.warn({ error: err }, "Timeout pending unban post release failed");
                }
              },
              5 * 60 * 1000,
            );

            return;
          }
        }

        // If message is from a bot, ignore it
        if (message.author.bot) return;
      }
    } else {
      // For all other channels, ignore bot messages
      if (message.author.bot) return;
    }

    // 2. Intercept command parsing in `#private-history`
    if (message.channelId === "1432792589953794148") {
      const parsed = parseBanCommandDetails(message.content);
      if (parsed) {
        try {
          let proofUrl = null;
          let banIsPermanent = parsed.isPermanent;

          const attachment = message.attachments.first();
          if (attachment) {
            if (isSpecialStopGif(attachment.url)) {
              banIsPermanent = true; // Force permanent ban
            } else {
              const { uploadToCloudinary } = require("../services/cloudinary.service");
              proofUrl = await uploadToCloudinary(attachment.url).catch(() => null);
            }
          }

          // If no duration and not forced permanent:
          if (parsed.days === null && !banIsPermanent) {
            const collection = await app.mongo.collection("pending_ban_triggers");
            const pendingId = new ObjectId().toString();
            await collection.insertOne({
              _id: new ObjectId(pendingId),
              guild_id: message.guild.id,
              target_id: parsed.targetId,
              reason: parsed.reason,
              proof_url: proofUrl,
              moderator_id: message.author.id,
              created_at: new Date(),
            });

            // Do NOT reply in #private-history!
            // Timeout after 5 minutes
            setTimeout(
              async () => {
                try {
                  const freshPending = await collection.findOne({ _id: new ObjectId(pendingId) });
                  if (freshPending) {
                    await collection.deleteOne({ _id: new ObjectId(pendingId) });

                    // Default to isPendingDuration: true and post card directly to 1522484842183397426
                    const service = app.services.scheduledUnbans;
                    const record = await service.schedule({
                      days: 0,
                      guildId: message.guild.id,
                      guildName: message.guild.name,
                      requestedById: message.author.id,
                      userId: parsed.targetId,
                      reason: parsed.reason,
                      proofUrl,
                      isPermanent: false,
                      isPendingDuration: true,
                    });
                    await service.postScheduledUnban(record, message.guild).catch(() => null);
                  }
                } catch (err) {
                  app.logger.warn({ error: err }, "Pending trigger timeout cleanup failed");
                }
              },
              5 * 60 * 1000,
            ); // 5 minutes

            return;
          }

          // Otherwise, we got a duration or it is permanent. Schedule it immediately but hold the post!
          const service = app.services.scheduledUnbans;
          const record = await service.schedule({
            days: banIsPermanent ? 0 : (parsed.days ?? 0),
            guildId: message.guild.id,
            guildName: message.guild.name,
            requestedById: message.author.id,
            userId: parsed.targetId,
            reason: parsed.reason,
            proofUrl,
            isPermanent: banIsPermanent,
            isPendingDuration: false,
          });

          const postCollection = await app.mongo.collection("pending_unban_posts");
          const pendingPostId = new ObjectId().toString();
          await postCollection.insertOne({
            _id: new ObjectId(pendingPostId),
            guild_id: message.guild.id,
            moderator_id: message.author.id,
            record_id: record.id,
            created_at: new Date(),
          });

          // Timeout release after 5 minutes
          setTimeout(
            async () => {
              try {
                const freshPost = await postCollection.findOne({
                  _id: new ObjectId(pendingPostId),
                });
                if (freshPost) {
                  const rec = await service.record(freshPost.record_id);
                  if (rec && !rec.notificationMessageId) {
                    await service.postScheduledUnban(rec, message.guild).catch(() => null);
                  }
                  await postCollection.deleteOne({ _id: new ObjectId(pendingPostId) });
                }
              } catch (err) {
                app.logger.warn({ error: err }, "Timeout pending unban post release failed");
              }
            },
            5 * 60 * 1000,
          ); // 5 minutes
        } catch (error) {
          app.logger.warn({ error, messageId: message.id }, "Automated setunban failed");
        }
        return; // Don't process as command audit log
      }
    }

    const parsed = parseExternalModerationCommand(message);
    if (!parsed) return;

    await app.services.auditLogs
      ?.create({
        guildId: message.guild.id,
        actorId: message.author.id,
        action: "EXTERNAL_MOD_COMMAND",
        targetId: parsed.targetId,
        metadata: {
          category: "command",
          channelId: message.channelId,
          channelName: message.channel?.name ?? null,
          command: parsed.command,
          commandCategory: parsed.category,
          content: message.content.slice(0, 500),
          messageId: message.id,
          targetToken: parsed.targetToken,
          username: message.author.tag || message.author.username || null,
        },
      })
      .catch((error) =>
        app.logger.warn(
          { error, guildId: message.guild.id, messageId: message.id },
          "external moderation command persistence failed",
        ),
      );
  },
  parseStandaloneDuration,
  parseBanCommandDetails,
};

function parseExternalModerationCommand(message) {
  const content = String(message.content ?? "").trim();
  const commandMatch = content.match(/^(?:[!?.\-/$]|d!|dyno\s+)([a-z][a-z0-9_-]{0,24})\b/i);
  if (!commandMatch) return null;

  const command = commandMatch[1].toLowerCase();
  const category = EXTERNAL_MOD_COMMANDS[command];
  if (!category) return null;

  const rest = content.slice(commandMatch[0].length).trim();
  const target = rest.match(/<@!?(\d{17,20})>/)?.[1] ?? rest.match(/\b\d{17,20}\b/)?.[0] ?? null;
  if (!target) return null;

  return {
    category,
    command,
    targetId: target,
    targetToken: rest.split(/\s+/)[0] ?? target,
  };
}

function parseBanCommandDetails(content) {
  const cleanedContent = String(content ?? "").trim();
  const commandMatch = cleanedContent.match(/^[!?.\-/$]b(an)?\s+(<@!?(\d+)>|(\d+))\s*(.*)/is);
  if (!commandMatch) return null;

  const targetId = commandMatch[3] || commandMatch[4];
  const restText = (commandMatch[5] || "").trim();

  let isPermanent = false;
  let days = null;
  let reason = restText;

  // 1. Check for permanent ban indicators
  const permPattern = /\b(perm|permanent)\b|دائم/i;
  if (permPattern.test(restText)) {
    isPermanent = true;
    reason = reason.replace(/\(دائم\)|دائم|\b(perm|permanent)\b/gi, "").trim();
  }

  // 2. Parse durations
  const dayMatch = restText.match(/\b(\d+)\s*(?:d|day|days|يوم|ايام|يومًا|يوما)\b/i);
  const weekMatch = restText.match(/\b(\d+)\s*(?:w|week|weeks|اسبوع|اسابيع)\b/i);
  const monthMatch = restText.match(/\b(\d+)\s*(?:m|month|months|شهر|شهور|أشهر)\b/i);

  if (dayMatch) {
    days = parseInt(dayMatch[1], 10);
    reason = reason.replace(dayMatch[0], "").trim();
  } else if (weekMatch) {
    days = parseInt(weekMatch[1], 10) * 7;
    reason = reason.replace(weekMatch[0], "").trim();
  } else if (monthMatch) {
    days = parseInt(monthMatch[1], 10) * 30;
    reason = reason.replace(monthMatch[0], "").trim();
  } else {
    if (/\bيومين\b/.test(restText)) {
      days = 2;
      reason = reason.replace(/\bيومين\b/g, "").trim();
    } else if (/\bاسبوع\b/.test(restText)) {
      days = 7;
      reason = reason.replace(/\bاسبوع\b/g, "").trim();
    } else if (/\bاسبوعين\b/.test(restText)) {
      days = 14;
      reason = reason.replace(/\bاسبوعين\b/g, "").trim();
    } else if (/\bشهر\b/.test(restText)) {
      days = 30;
      reason = reason.replace(/\bشهر\b/g, "").trim();
    } else if (/\bشهرين\b/.test(restText)) {
      days = 60;
      reason = reason.replace(/\bشهرين\b/g, "").trim();
    }
  }

  reason = reason.replace(/^[\s,.\-;:|\\/#@!%^&*()_+={}[\]]+/g, "").trim();
  reason = reason.replace(/[\s,.\-;:|\\/#@!%^&*()_+={}[\]]+$/g, "").trim();
  if (!reason) reason = null;

  return {
    targetId,
    days,
    isPermanent,
    reason,
  };
}

function parseStandaloneDuration(content) {
  const fullText = String(content ?? "").trim();
  if (!fullText) return null;

  // Split into lines and try each one as a potential duration
  const lines = fullText
    .split(/[\n\r]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  let foundDuration = null;
  const reasonLines = [];

  for (const line of lines) {
    const dur = _parseSingleLineDuration(line);
    if (dur && !foundDuration) {
      foundDuration = dur;
    } else {
      reasonLines.push(line);
    }
  }

  if (!foundDuration) return null;

  const reason = reasonLines.join(" ").trim() || null;
  return { ...foundDuration, reason };
}

function normalizeArabicNumerals(str) {
  const arabicNumerals = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  return str.replace(/[٠-٩]/g, (w) => arabicNumerals.indexOf(w));
}

function _parseSingleLineDuration(line) {
  // Normalize Arabic numerals to standard digits first
  const normalized = normalizeArabicNumerals(line.toLowerCase().trim());
  // Remove internal hyphens used as separators: "9-year" → "9 year"
  const cleaned = normalized.replace(/(\d)\s*-\s*([a-zأ-ي])/g, "$1 $2");

  if (/^(perm|permanent|دائم)$/i.test(cleaned)) {
    return { days: 0, isPermanent: true };
  }

  // Day  — "14d", "14 day", "14 days", "14 يوم"
  const dayMatch = cleaned.match(/^(\d+)\s*(?:d|days?|يوم|ايام|يومًا|يوما)$/);
  if (dayMatch) return { days: parseInt(dayMatch[1], 10), isPermanent: false };

  // Week — "2w", "2 week", "2 weeks", "2 اسبوع"
  const weekMatch = cleaned.match(/^(\d+)\s*(?:w|weeks?|اسبوع|اسابيع)$/);
  if (weekMatch) return { days: parseInt(weekMatch[1], 10) * 7, isPermanent: false };

  // Month — "3m", "3 month", "3 months", "3 شهر"
  const monthMatch = cleaned.match(/^(\d+)\s*(?:m|months?|شهر|شهور|أشهر)$/);
  if (monthMatch) return { days: parseInt(monthMatch[1], 10) * 30, isPermanent: false };

  // Year — "9y", "9year", "9 year", "9years", "9 years", "9-year"
  const yearMatch = cleaned.match(/^(\d+)\s*(?:y|years?|سنة|سنوات|سنين)$/);
  if (yearMatch) return { days: parseInt(yearMatch[1], 10) * 365, isPermanent: false };

  // Arabic fixed words
  if (/^(يوم|يومًا|يوما)$/.test(cleaned)) return { days: 1, isPermanent: false };
  if (/^يومين$/.test(cleaned)) return { days: 2, isPermanent: false };
  if (/^(اسبوع|أسبوع)$/.test(cleaned)) return { days: 7, isPermanent: false };
  if (/^اسبوعين$/.test(cleaned)) return { days: 14, isPermanent: false };
  if (/^(نصف شهر|نص شهر)$/.test(cleaned)) return { days: 15, isPermanent: false };
  if (/^شهر$/.test(cleaned)) return { days: 30, isPermanent: false };
  if (/^شهرين$/.test(cleaned)) return { days: 60, isPermanent: false };
  if (/^(نصف سنة|نص سنة|نصف سنه|نص سنه)$/.test(cleaned)) return { days: 182, isPermanent: false };
  if (/^سنة$/.test(cleaned)) return { days: 365, isPermanent: false };
  if (/^سنتين$/.test(cleaned)) return { days: 730, isPermanent: false };

  return null;
}

function isSpecialStopGif(url) {
  if (!url) return false;
  const baseUrl = url.split("?")[0];
  return (
    baseUrl.includes("1428540073011449947/ezgif-7258d9245c1751.gif") ||
    baseUrl.includes("ezgif-7258d9245c1751.gif")
  );
}
