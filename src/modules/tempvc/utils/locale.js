const messages = {
  "en-US": {
    notConfigured: "Temp VC is not configured in this server.",
    notManager: "You must own or co-own this temporary room.",
    noRoom: "No temporary room could be found for you.",
    missingChannel: "The temporary voice channel no longer exists.",
    setupDone: "Temp VC is ready. Join {channel} to create a room.",
    panelSent: "The Temp VC control panel was sent.",
    updated: "Room settings updated.",
    deleted: "The temporary room was deleted.",
    userRequired: "Choose a valid server member.",
    targetInRoom: "That member must be in this temporary room.",
    ownerPresent: "The current owner is still in the room.",
  },
  ar: {
    notConfigured: "لم يتم إعداد نظام الغرف الصوتية المؤقتة في هذا السيرفر.",
    notManager: "يجب أن تكون مالك الغرفة المؤقتة أو شريك المالك.",
    noRoom: "لم يتم العثور على غرفة صوتية مؤقتة تخصك.",
    missingChannel: "القناة الصوتية المؤقتة لم تعد موجودة.",
    setupDone: "تم إعداد النظام. انضم إلى {channel} لإنشاء غرفة.",
    panelSent: "تم إرسال لوحة تحكم الغرف المؤقتة.",
    updated: "تم تحديث إعدادات الغرفة.",
    deleted: "تم حذف الغرفة المؤقتة.",
    userRequired: "اختر عضوا صالحا من السيرفر.",
    targetInRoom: "يجب أن يكون العضو داخل هذه الغرفة المؤقتة.",
    ownerPresent: "مالك الغرفة الحالي ما زال داخلها.",
  },
};

function translate(locale, key, variables = {}) {
  const template = messages[locale]?.[key] ?? messages["en-US"][key] ?? key;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => String(variables[name] ?? ""));
}

module.exports = { translate };
