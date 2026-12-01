import { AttachmentBuilder, SlashCommandBuilder } from 'discord.js';
import { UserError } from '../lib/errors.js';
import { caption, downloadAttachment, inspect, speechBubble, toGif, toPng } from '../lib/media.js';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // Discord's default upload limit for bots

const fileOption = (o) => o.setName('file').setDescription('Image or GIF').setRequired(true);
const gifOption = (o) =>
  o.setName('gif').setDescription('Output as a GIF (defaults to yes if the input is animated)');

export const data = new SlashCommandBuilder()
  .setName('convert')
  .setDescription('Convert and edit images and GIFs')
  .addSubcommand((s) =>
    s.setName('image').setDescription('GIF or image to PNG (uses the first frame)').addAttachmentOption(fileOption),
  )
  .addSubcommand((s) =>
    s.setName('gif').setDescription('Image to GIF (animated WebP stays animated)').addAttachmentOption(fileOption),
  )
  .addSubcommand((s) =>
    s
      .setName('caption')
      .setDescription('Add a meme-style caption above an image or GIF')
      .addAttachmentOption(fileOption)
      .addStringOption((o) => o.setName('text').setDescription('Caption text').setRequired(true).setMaxLength(300))
      .addBooleanOption(gifOption),
  )
  .addSubcommand((s) =>
    s
      .setName('speechbubble')
      .setDescription('Add a speech bubble to the top of an image or GIF')
      .addAttachmentOption(fileOption)
      .addBooleanOption(gifOption)
      .addStringOption((o) =>
        o
          .setName('tail')
          .setDescription('Which side the bubble tail points to (default left)')
          .addChoices({ name: 'Left', value: 'left' }, { name: 'Right', value: 'right' }),
      )
      .addStringOption((o) =>
        o
          .setName('style')
          .setDescription('Transparent cutout (default) or solid white')
          .addChoices({ name: 'Cutout', value: 'cutout' }, { name: 'White', value: 'white' }),
      ),
  );

export async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  const attachment = interaction.options.getAttachment('file');

  await interaction.deferReply();
  const input = await downloadAttachment(attachment);
  const info = await inspect(input);
  const wantGif = interaction.options.getBoolean('gif') ?? info.animated;

  let output;
  let ext;
  switch (sub) {
    case 'image':
      output = await toPng(input);
      ext = 'png';
      break;
    case 'gif':
      output = await toGif(input);
      ext = 'gif';
      break;
    case 'caption':
      output = await caption(input, interaction.options.getString('text'), { gif: wantGif });
      ext = wantGif ? 'gif' : 'png';
      break;
    case 'speechbubble':
      output = await speechBubble(input, {
        gif: wantGif,
        tail: interaction.options.getString('tail') ?? 'left',
        style: interaction.options.getString('style') ?? 'cutout',
      });
      ext = wantGif ? 'gif' : 'png';
      break;
    default:
      throw new UserError('Unknown subcommand.');
  }

  if (output.length > MAX_UPLOAD_BYTES) {
    throw new UserError(
      `The result is ${(output.length / 1024 / 1024).toFixed(1)} MB, over Discord's upload limit. Try a smaller or shorter file.`,
    );
  }

  const baseName = attachment.name.replace(/\.[^.]+$/, '') || 'image';
  await interaction.editReply({
    files: [new AttachmentBuilder(output, { name: `${baseName}-${sub}.${ext}` })],
  });
}
