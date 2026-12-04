import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    id: {
      type: Number,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Project name is required"],
      trim: true,
      maxlength: [300, "Project name cannot exceed 300 characters"],
    },
    category: {
      type: String,
      required: [true, "Project category is required"],
      trim: true,
      maxlength: [120, "Category cannot exceed 120 characters"],
      index: true,
    },
    img: {
      type: String,
      required: [true, "Project image URL or path is required"],
      trim: true,
    },
    featured: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "projects",
  }
);

projectSchema.index({ name: 1, category: 1 });

/**
 * Formats a Mongoose project document for clean API responses.
 */
export function formatProject(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    _id: obj._id ? String(obj._id) : undefined,
    id: obj.id,
    name: obj.name,
    category: obj.category,
    img: obj.img,
    featured: Boolean(obj.featured),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

const Project =
  mongoose.models.Project || mongoose.model("Project", projectSchema);

export default Project;
