import mongoose from "mongoose";

const projectImageSchema = new mongoose.Schema(
  {
    fileName: {
      type: String,
      trim: true,
      maxlength: [255, "File name cannot exceed 255 characters"],
      default: "image",
    },
    contentType: {
      type: String,
      required: true,
      trim: true,
    },
    data: {
      type: Buffer,
      required: true,
    },
    size: {
      type: Number,
      required: true,
    },
    uploadedBy: {
      type: String,
      trim: true,
      default: "admin",
    },
  },
  {
    timestamps: true,
    collection: "project_images",
  }
);

const ProjectImage =
  mongoose.models.ProjectImage ||
  mongoose.model("ProjectImage", projectImageSchema);

export default ProjectImage;
