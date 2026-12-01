from rest_framework import serializers
from .models import Task, Subtask, TaskActivity
from django.contrib.auth import get_user_model

User = get_user_model()


def _build_user_summary(user):
    if user.first_name:
        name = f"{user.first_name} {user.last_name}" if user.last_name else user.first_name
        initials = f"{user.first_name[0]}{user.last_name[0]}" if user.last_name else user.first_name[0]
    else:
        name = user.username
        initials = user.username[0].upper()

    return {
        'id': user.id,
        'name': name.strip(),
        'initials': initials.upper(),
        'avatar': getattr(user, 'avatar', '') or '',
    }


class SubtaskSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subtask
        fields = ['id', 'task', 'title', 'is_completed', 'order', 'created_at']
        read_only_fields = ['id', 'task', 'created_at']

    def validate_title(self, value):
        cleaned = (value or '').strip()
        if not cleaned:
            raise serializers.ValidationError("Alt görev başlığı boş olamaz.")
        return cleaned


class TaskSerializer(serializers.ModelSerializer):
    assignees = serializers.PrimaryKeyRelatedField(
        source='assigned_to',
        queryset=User.objects.all(),
        many=True,
        required=False
    )
    subtasks = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        write_only=True
    )

    class Meta:
        model = Task
        fields = [
            'id', 'organization', 'unit', 'project', 'title', 'description',
            'status', 'priority', 'assignees', 'subtasks', 'order', 'start_date', 'due_date',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['organization']

    def _validate_year(self, value):
        if value and not (2000 <= value.year <= 2100):
            raise serializers.ValidationError("Yıl 2000 ile 2100 arasında olmalıdır.")
        return value

    def validate_start_date(self, value):
        return self._validate_year(value)

    def validate_due_date(self, value):
        return self._validate_year(value)

    def validate(self, attrs):
        start = attrs.get('start_date', getattr(self.instance, 'start_date', None))
        due = attrs.get('due_date', getattr(self.instance, 'due_date', None))
        if start and due and start > due:
            raise serializers.ValidationError({"due_date": "Teslim tarihi başlangıç tarihinden önce olamaz."})
        return attrs

    def _sync_subtasks(self, task, subtasks_data):
        existing_map = {st.id: st for st in task.subtasks.all()}
        kept_ids = []
        for idx, item in enumerate(subtasks_data):
            if not isinstance(item, dict):
                continue
            raw_title = str(item.get('title') or '').strip()
            if not raw_title:
                continue
            is_completed = bool(item.get('is_completed', False))
            order = item.get('order', idx)
            st_id = item.get('id')
            if st_id and st_id in existing_map:
                st = existing_map[st_id]
                st.title = raw_title
                st.is_completed = is_completed
                st.order = order
                st.save(update_fields=['title', 'is_completed', 'order'])
                kept_ids.append(st.id)
            else:
                st = Subtask.objects.create(
                    task=task,
                    title=raw_title,
                    is_completed=is_completed,
                    order=order,
                )
                kept_ids.append(st.id)
        task.subtasks.exclude(id__in=kept_ids).delete()

    def create(self, validated_data):
        subtasks_data = validated_data.pop('subtasks', None)
        task = super().create(validated_data)
        if subtasks_data is not None:
            self._sync_subtasks(task, subtasks_data)
        return task

    def update(self, instance, validated_data):
        subtasks_data = validated_data.pop('subtasks', None)
        task = super().update(instance, validated_data)
        if subtasks_data is not None:
            self._sync_subtasks(task, subtasks_data)
        return task

    def to_representation(self, instance):
        representation = super().to_representation(instance)
        # return {id, name, initials, avatar} for assignees as requested by PLAN.md and frontend types
        representation['assignees'] = [
            _build_user_summary(user)
            for user in instance.assigned_to.all()
        ]
        representation['subtasks'] = SubtaskSerializer(
            instance.subtasks.all(), many=True
        ).data

        # Serialize unit and project as objects for frontend, instead of just IDs
        # To keep it simple, we inject them in to_representation, but accept IDs for writes.
        if instance.unit:
            representation['unit'] = {
                'id': instance.unit.id,
                'name': instance.unit.name,
                'code': instance.unit.code,
                'color': instance.unit.color
            }
        else:
            representation['unit'] = None

        if instance.project:
            representation['project'] = {
                'id': instance.project.id,
                'name': instance.project.name,
                'color': instance.project.color
            }
        else:
            representation['project'] = None

        return representation


class TaskActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskActivity
        fields = ['id', 'task', 'user', 'activity_type', 'content', 'created_at']
        read_only_fields = ['task', 'user', 'activity_type', 'created_at']

    def to_representation(self, instance):
        representation = super().to_representation(instance)
        representation['user_info'] = _build_user_summary(instance.user)
        return representation